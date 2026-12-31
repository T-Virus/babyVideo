// ============================================================
// 外链视频接入：解析（直链 / HLS / 平台页面 / 纯净内嵌）+ 服务端代理
// - 后台填写任意视频资源或平台分享链接，由服务端解析出可播放的视频源
// - 播放统一走本服务代理：补齐 Referer/UA、转发 Range、改写 HLS 播放列表
// - 内嵌回退仅渲染平台播放器视频区域：禁止跳转/弹窗，参数关闭推荐、弹幕、相关视频
// - 代理地址使用 HMAC 签名，避免成为开放代理
// ============================================================

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { Readable } from "node:stream";
import { probeVideoDuration } from "@/lib/server/media-meta";
import { uploadRoot } from "@/lib/server/upload";
import { mediaSignature, verifyMediaSignature } from "@/lib/server/auth";

export type ExternalVideoKind = "direct" | "hls" | "page" | "embed";

export interface ResolvedExternalVideo {
  url: string; // 规范化后的原始链接
  kind: ExternalVideoKind;
  platform: string; // bilibili / youtube / tencent / youku / douyin / generic / ""
  sourceLabel: string; // 供后台展示的来源描述
  title: string;
  durationSec: number | null;
  coverUrl: string; // 远端封面图
  cover: string; // 已下载到本地的封面地址（/api/media/covers/...）
  embedUrl: string; // 纯净内嵌播放器地址
  streamUrl: string; // 解析出的真实视频源（播放时会重新解析的平台链接仅作参考）
  note: string;
  linkNext: string; // macCMS 播放页的下一集地址（用于包装链接拼接）
}

export class VideoResolveError extends Error {}

const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MEDIA_EXT = /\.(mp4|m4v|webm|mov|ogv|ogg|mkv|flv|ts)(?:[?#]|$)/i;
const HLS_EXT = /\.m3u8(?:[?#]|$)/i;
const DEFAULT_CCTV_API_BASE = "https://vdn.apps.cntv.cn";
// 仅用于离线自动化测试改写央视上游；生产环境固定为官方接口
const CCTV_API_BASE = process.env.BABY_CCTV_API_BASE || DEFAULT_CCTV_API_BASE;
const DEFAULT_BILIBILI_API_BASE = "https://api.bilibili.com";
// 仅用于离线自动化测试改写 B 站上游；生产环境固定为官方接口
const BILIBILI_API_BASE = process.env.BABY_BILIBILI_API_BASE || DEFAULT_BILIBILI_API_BASE;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;
const MAX_COVER_BYTES = 5 * 1024 * 1024;

// SSRF 防护：云元数据地址与链路本地地址一律拒绝对外请求；
// 设置 BABY_BLOCK_PRIVATE_UPSTREAM=1 后，同时拒绝回环与内网地址（面向公网部署）
const BLOCK_PRIVATE_UPSTREAM = process.env.BABY_BLOCK_PRIVATE_UPSTREAM === "1";
const METADATA_HOSTS = new Set([
  "metadata.google.internal",
  "metadata.goog",
  "metadata.azure.internal",
  "instance-data",
]);

function isUnsafeUpstreamHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, "");
  if (METADATA_HOSTS.has(host) || host.endsWith(".metadata.google.internal")) return true;
  const bare = host.replace(/^::ffff:/i, "");
  // IPv6 链路本地（fe80::/10）与唯一本地（fc00::/7）
  if (/^fe[89ab][0-9a-f]:/i.test(bare) || /^f[cd][0-9a-f]{2}:/i.test(bare)) return true;
  if (BLOCK_PRIVATE_UPSTREAM && (bare === "::1" || bare === "::")) return true;
  const m = bare.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  // 169.254.0.0/16 包含 AWS/GCP/Azure 元数据服务 169.254.169.254，恒拒绝
  if (a === 169 && b === 254) return true;
  if (!BLOCK_PRIVATE_UPSTREAM) return false;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function assertSafeUpstream(rawUrl: string): void {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new VideoResolveError("目标地址不合法");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new VideoResolveError("仅支持 http(s) 地址");
  }
  if (isUnsafeUpstreamHost(u.hostname)) {
    throw new VideoResolveError("目标地址被安全策略拒绝");
  }
}

function baseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "User-Agent": DESKTOP_UA,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.6",
    ...extra,
  };
}

function describeFetchError(e: unknown): string {
  if (e instanceof Error) {
    const name = e.name || "";
    if (name === "TimeoutError" || name === "AbortError") return "请求超时";
    const cause = (e as { cause?: { code?: string; message?: string } }).cause;
    if (cause?.code) {
      return cause.message ? `${cause.code}（${cause.message}）` : cause.code;
    }
    return e.message || name || "未知错误";
  }
  return String(e);
}

function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  ms = 9000
): Promise<Response> {
  assertSafeUpstream(url);
  return fetch(url, {
    redirect: "follow",
    ...init,
    signal: AbortSignal.timeout(ms),
  });
}

/** 仅凭 URL 识别平台（供批量导入在未在线解析时兜底标注） */
export function detectPlatformFromUrl(raw: string): string {
  try {
    const hint = detectPlatform(new URL(extractUrl(raw)));
    return hint.platform;
  } catch {
    return "";
  }
}

/** 从后台输入（可能是分享文案）中提取并规范化 http(s) 链接 */
export function extractUrl(input: string): string {
  const text = String(input || "").trim();
  if (!text) throw new VideoResolveError("请填写视频链接");
  let candidate = "";
  const m = text.match(/https?:\/\/[^\s<>"'`，。；、）)】]+/i);
  if (m) candidate = m[0];
  else if (/^\/\//.test(text)) candidate = `https:${text.split(/\s/)[0]}`;
  else if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(text)) candidate = `https://${text.split(/\s/)[0]}`;
  if (!candidate) throw new VideoResolveError("请输入合法的 http(s) 视频链接");
  candidate = candidate.replace(/[.,;:!?]+$/g, "");
  try {
    const u = new URL(candidate);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      throw new Error("bad protocol");
    }
    return u.toString();
  } catch {
    throw new VideoResolveError("请输入合法的 http(s) 视频链接");
  }
}

function decodeEscaped(s: string): string {
  return s
    .replace(/\\u002[fF]/g, "/")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003[dD]/gi, "=")
    .replace(/\\u003[fF]/gi, "?")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .replace(/&#x2F;/gi, "/")
    .replace(/&quot;/g, '"');
}

function absUrl(raw: string, base: string): string {
  const s = decodeEscaped(String(raw || "")).trim();
  if (!s || /^(data|javascript|blob):/i.test(s)) return "";
  try {
    const u = new URL(s, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch {
    return "";
  }
}

/** 安全读取响应体前 max 字节后取消，避免被超大文件拖垮内存 */
async function readLimited(res: Response, max: number): Promise<Buffer> {
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (total < max) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.length > 0) {
        chunks.push(Buffer.from(value));
        total += value.length;
      }
    }
  } catch {
    // 读取中断时返回已拿到的部分
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore
    }
  }
  return Buffer.concat(chunks).subarray(0, max);
}

// ---------- 平台识别 ----------

interface PlatformHint {
  platform: string;
  bvid?: string;
  avid?: string;
  bangumi?: string;
  youtubeId?: string;
  tencentId?: string;
  youkuId?: string;
  douyinId?: string;
  cctvGuid?: string;
  cctvVid?: string;
  page: number;
}

/** 精确匹配平台域名及其子域，避免 evilbilibili.com 之类仿冒域名被误判为平台链接 */
function hostIs(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function detectPlatform(u: URL): PlatformHint {
  const host = u.hostname.toLowerCase();
  const pathname = u.pathname;
  const page = Math.max(1, Number(u.searchParams.get("p") || 1) || 1);

  if (host === "b23.tv" || hostIs(host, "bilibili.com") || hostIs(host, "bilibili.tv")) {
    const text = u.toString();
    const bvid = text.match(/BV[0-9A-Za-z]{8,}/)?.[0];
    if (bvid) return { platform: "bilibili", bvid, page };
    const avid = pathname.match(/\/video\/av(\d+)/i)?.[1];
    if (avid) return { platform: "bilibili", avid, page };
    const bangumi = pathname.match(/\/bangumi\/play\/(ep\d+|ss\d+)/i)?.[1];
    if (bangumi) return { platform: "bilibili", bangumi, page };
    return { platform: "bilibili", page };
  }
  if (host === "youtu.be") {
    const id = pathname.split("/").filter(Boolean)[0];
    return { platform: "youtube", youtubeId: id, page };
  }
  if (hostIs(host, "youtube.com") || hostIs(host, "youtube-nocookie.com")) {
    const id =
      u.searchParams.get("v") ||
      pathname.match(/\/(?:embed|shorts|live)\/([0-9A-Za-z_-]{6,})/)?.[1];
    return { platform: "youtube", youtubeId: id || undefined, page };
  }
  if (hostIs(host, "v.qq.com")) {
    const id =
      pathname.match(/\/x\/(?:page|cover)\/(?:[^/]+\/)?([A-Za-z0-9]+)\.html/)?.[1] ||
      pathname.match(/\/([A-Za-z0-9]{8,})\.html/)?.[1];
    if (id) return { platform: "tencent", tencentId: id, page };
    return { platform: "tencent", page };
  }
  if (hostIs(host, "youku.com")) {
    const id =
      pathname.match(/id_([A-Za-z0-9=]+)\.html/)?.[1] ||
      pathname.match(/\/embed\/([A-Za-z0-9=]+)/)?.[1];
    if (id) return { platform: "youku", youkuId: id, page };
    return { platform: "youku", page };
  }
  // 土豆视频已并入优酷：play.tudou.com/v_show/id_<vid>.html 与优酷共用 vid
  // 旧版 /programs/view/<短码> 无法直接映射到优酷 vid，交给重定向跟随
  if (hostIs(host, "tudou.com")) {
    const id =
      pathname.match(/id_([A-Za-z0-9=]+)(?:\.html)?/i)?.[1] ||
      pathname.match(/\/embed\/([A-Za-z0-9=]+)/i)?.[1];
    if (id) return { platform: "tudou", youkuId: id, page };
    return { platform: "tudou", page };
  }
  if (hostIs(host, "douyin.com")) {
    const id = pathname.match(/\/(?:video|note)\/(\d+)/)?.[1];
    return { platform: "douyin", douyinId: id, page };
  }
  // 央视网 / 央广网系：tv.cctv.cn、www.cctv.cn、m.cctv.cn、news.cctv.cn、cntv.cn 等
  if (
    hostIs(host, "cctv.cn") ||
    hostIs(host, "cntv.cn") ||
    hostIs(host, "cctv.com") ||
    hostIs(host, "cntv.com")
  ) {
    const queryGuid = u.searchParams.get("guid") || u.searchParams.get("pid") || "";
    // 央视视频信息接口对 GUID 大小写敏感（老视频 GUID 含大写字母），必须保留原始写法
    if (/^[0-9a-f]{32}$/i.test(queryGuid)) {
      return { platform: "cctv", cctvGuid: queryGuid, page };
    }
    const vid =
      pathname.match(/VID[A-Za-z0-9]{10,}/i)?.[0] ||
      u.searchParams.get("contentid") ||
      "";
    if (vid) return { platform: "cctv", cctvVid: vid, page };
    return { platform: "cctv", page };
  }
  return { platform: "", page };
}

export function platformReferer(platform: string, fallbackUrl: string): string {
  const map: Record<string, string> = {
    bilibili: "https://www.bilibili.com/",
    youtube: "https://www.youtube.com/",
    tencent: "https://v.qq.com/",
    youku: "https://www.youku.com/",
    tudou: "https://play.tudou.com/",
    douyin: "https://www.douyin.com/",
    cctv: "https://tv.cctv.cn/",
  };
  if (platform && map[platform]) return map[platform];
  try {
    return `${new URL(fallbackUrl).origin}/`;
  } catch {
    return "";
  }
}

export function refererForUrl(url: string, platform?: string): string {
  return platformReferer(platform || "", url);
}

function labelOfPlatform(platform: string): string {
  const map: Record<string, string> = {
    bilibili: "B站",
    youtube: "YouTube",
    tencent: "腾讯视频",
    youku: "优酷",
    tudou: "土豆网",
    douyin: "抖音",
    cctv: "央视网",
    generic: "网页视频",
  };
  return map[platform] || "外链";
}

// ---------- 纯净内嵌地址 ----------

export function youtubeEmbedUrl(id: string): string {
  const u = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`);
  u.searchParams.set("autoplay", "0");
  u.searchParams.set("rel", "0");
  u.searchParams.set("modestbranding", "1");
  u.searchParams.set("iv_load_policy", "3");
  u.searchParams.set("controls", "0");
  u.searchParams.set("disablekb", "1");
  u.searchParams.set("playsinline", "1");
  u.searchParams.set("fs", "1");
  return u.toString();
}

const EMBED_HOST_HINTS = [
  /(^|\.)youtube(-nocookie)?\.com$/i,
  /(^|\.)youtu\.be$/i,
  /(^|\.)bilibili\.com$/i,
  /(^|\.)v\.qq\.com$/i,
  /(^|\.)youku\.com$/i,
  /(^|\.)tudou\.com$/i,
  /(^|\.)douyin\.com$/i,
  /(^|\.)iqiyi\.com$/i,
  /(^|\.)vimeo\.com$/i,
  /(^|\.)dailymotion\.com$/i,
  /(^|\.)ixigua\.com$/i,
  /(^|\.)kuaishou\.com$/i,
  /(^|\.)cctv\.cn$/i,
  /(^|\.)cntv\.cn$/i,
];

function isEmbeddableUrl(u: URL): boolean {
  const host = u.hostname.toLowerCase();
  if (EMBED_HOST_HINTS.some((re) => re.test(host))) return true;
  return /\/(?:embed|player|iframe)(?:\/|$)/i.test(u.pathname);
}

/** 清洗内嵌地址：关闭弹幕/相关推荐/自动播放，只保留视频播放器本体 */
function cleanEmbedUrl(raw: string): string {
  try {
    const u = new URL(decodeEscaped(raw));
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    if (!isEmbeddableUrl(u)) return "";
    const host = u.hostname.toLowerCase();
    if (
      hostIs(host, "youtube.com") ||
      hostIs(host, "youtube-nocookie.com") ||
      host === "youtu.be"
    ) {
      const id =
        u.pathname.match(/\/embed\/([^/?#]+)/)?.[1] ||
        u.searchParams.get("v") ||
        u.pathname.replace(/^\//, "").split("/")[0];
      if (id) return youtubeEmbedUrl(id);
      return "";
    }
    u.searchParams.set("danmaku", "0");
    // 由播放组件在点击播放时统一切换为 autoplay=1
    u.searchParams.set("autoplay", "0");
    return u.toString();
  } catch {
    return "";
  }
}

// ---------- 视频时长探测（远端 Range 抓取 moov/mvhd 或解析 m3u8） ----------

async function probeRemoteDuration(
  url: string,
  referer: string,
  isHls: boolean
): Promise<number | null> {
  if (isHls) return probeHlsDuration(url, referer);
  try {
    const res = await fetchWithTimeout(
      url,
      {
        headers: baseHeaders({
          Referer: referer,
          Accept: "*/*",
          Range: "bytes=0-6291455",
          "Accept-Encoding": "identity",
        }),
      },
      8000
    );
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("mpegurl")) return probeHlsDuration(url, referer);
    let total = Number(res.headers.get("content-length") || 0);
    const contentRange = res.headers.get("content-range");
    if (res.status === 206 && contentRange) {
      const m = contentRange.match(/\/(\d+)\s*$/);
      if (m) total = Number(m[1]);
    }
    // 响应支持 Range 时只读取头部片段（faststart 的 mp4 头部即含 moov）
    if (res.status === 206 || total <= 6 * 1024 * 1024) {
      const buf = await readLimited(res, 6 * 1024 * 1024);
      const sec = probeVideoDuration(buf);
      if (sec) return Math.max(1, Math.round(sec));
      // moov 在尾部且已拿到完整文件时，上面已解析过，无需再请求
      if (total > 0 && buf.length >= total) return null;
    } else {
      await res.body?.cancel().catch(() => {});
    }
    // 再尝试尾部 1.5MB（moov 位于文件末尾的 mp4）
    const tailRange = total > 0 ? `bytes=${Math.max(0, total - 1536 * 1024)}-${total - 1}` : "bytes=-1572864";
    const tail = await fetchWithTimeout(
      url,
      {
        headers: baseHeaders({
          Referer: referer,
          Accept: "*/*",
          Range: tailRange,
          "Accept-Encoding": "identity",
        }),
      },
      8000
    );
    if (!tail.ok) {
      await tail.body?.cancel().catch(() => {});
      return null;
    }
    if (tail.status !== 206) {
      await tail.body?.cancel().catch(() => {});
      return null;
    }
    const tailBuf = await readLimited(tail, 1572864);
    const sec = probeVideoDuration(tailBuf);
    return sec ? Math.max(1, Math.round(sec)) : null;
  } catch {
    return null;
  }
}

async function probeHlsDuration(
  url: string,
  referer: string,
  depth = 0
): Promise<number | null> {
  try {
    const res = await fetchWithTimeout(
      url,
      { headers: baseHeaders({ Referer: referer, Accept: "*/*" }) },
      8000
    );
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const text = (await readLimited(res, MAX_PLAYLIST_BYTES)).toString("utf8");
    if (!text.includes("#EXTM3U")) return null;
    if (/#EXT-X-STREAM-INF/i.test(text)) {
      const lines = text.split(/\r?\n/);
      let best = "";
      let bestBw = -1;
      for (let i = 0; i < lines.length; i += 1) {
        if (!lines[i].startsWith("#EXT-X-STREAM-INF")) continue;
        const bw = Number(lines[i].match(/BANDWIDTH=(\d+)/)?.[1] || 0);
        const next = lines.slice(i + 1).find((l) => l.trim() && !l.startsWith("#"));
        if (next && bw > bestBw) {
          bestBw = bw;
          best = next.trim();
        }
      }
      if (best && depth < 2) {
        return probeHlsDuration(absUrl(best, url), referer, depth + 1);
      }
    }
    let total = 0;
    let found = false;
    for (const m of text.matchAll(/#EXTINF:([\d.]+)/g)) {
      const v = Number(m[1]);
      if (Number.isFinite(v) && v > 0) {
        total += v;
        found = true;
      }
    }
    return found && total > 0 ? Math.max(1, Math.round(total)) : null;
  } catch {
    return null;
  }
}

// ---------- 封面下载 ----------

export async function downloadCover(coverUrl: string, referer: string): Promise<string> {
  if (!coverUrl) return "";
  const abs = absUrl(coverUrl, "https://example.invalid/");
  if (!abs) return "";
  try {
    const res = await fetchWithTimeout(
      abs,
      { headers: baseHeaders({ Referer: referer, Accept: "image/*,*/*;q=0.8" }) },
      7000
    );
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return "";
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase().split(";")[0].trim();
    if (!ct.startsWith("image/")) {
      await res.body?.cancel().catch(() => {});
      return "";
    }
    const buf = await readLimited(res, MAX_COVER_BYTES + 1);
    if (buf.length === 0 || buf.length > MAX_COVER_BYTES) return "";
    const extMap: Record<string, string> = {
      "image/jpeg": ".jpg",
      "image/jpg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
      "image/gif": ".gif",
    };
    const ext = extMap[ct] || ".jpg";
    const dir = path.join(/*turbopackIgnore: true*/ uploadRoot(), "covers");
    fs.mkdirSync(dir, { recursive: true });
    const name = `remote-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}${ext}`;
    await fs.promises.writeFile(path.join(/*turbopackIgnore: true*/ dir, name), buf);
    return `/api/media/covers/${name}`;
  } catch {
    return "";
  }
}

// ---------- 各平台解析 ----------

// ---------- B 站匿名风控 Cookie / 轻量节流 ----------
// 云主机出口 IP 无 Cookie 高频请求 api.bilibili.com 容易触发 -412 风控：
// 1) 先访问 B 站首页取匿名 buvid3 / b_nut / b_lsid 并缓存；
// 2) 单进程内串行化 B 站 API 请求并加最小间隔，避免批量导入时 6 并发直接打爆限流；
// 3) 遇到 -412 / 412 / 429 时刷新 Cookie 退避重试一次。

interface BiliCookieState {
  value: string;
  at: number;
}
let biliCookie: BiliCookieState = { value: "", at: 0 };
const BILI_COOKIE_TTL_MS = 30 * 60 * 1000;
let biliQueue: Promise<void> = Promise.resolve();
let biliLastAt = 0;
const BILI_MIN_GAP_MS = 120;

function isLiveBiliApi(): boolean {
  return BILIBILI_API_BASE === DEFAULT_BILIBILI_API_BASE;
}

async function ensureBiliCookie(): Promise<string> {
  if (!isLiveBiliApi()) return "";
  const now = Date.now();
  if (biliCookie.value && now - biliCookie.at < BILI_COOKIE_TTL_MS) return biliCookie.value;
  try {
    const res = await fetchWithTimeout("https://www.bilibili.com/", { headers: baseHeaders() }, 6000);
    const rawSetCookie =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [res.headers.get("set-cookie") || ""];
    const parts = rawSetCookie
      .map((line) => String(line || "").split(";")[0].trim())
      .filter((kv) => /^(buvid3|buvid4|b_nut|b_lsid)=/i.test(kv));
    await res.body?.cancel().catch(() => {});
    if (parts.length > 0) {
      biliCookie = { value: parts.join("; "), at: now };
      return biliCookie.value;
    }
  } catch {
    /* 取不到 Cookie 时继续按无 Cookie 请求 */
  }
  return "";
}

async function biliThrottle(): Promise<void> {
  if (!isLiveBiliApi()) return;
  const prev = biliQueue;
  let release!: () => void;
  biliQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  const wait = Math.max(0, biliLastAt + BILI_MIN_GAP_MS - Date.now());
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  biliLastAt = Date.now();
  release();
}

async function biliJson(url: string): Promise<Record<string, unknown> | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      // 触发风控后刷新匿名 Cookie 并短退避
      biliCookie = { value: "", at: 0 };
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    await biliThrottle();
    const cookie = await ensureBiliCookie();
    try {
      const res = await fetchWithTimeout(
        url,
        {
          headers: baseHeaders({
            Referer: "https://www.bilibili.com/",
            Origin: "https://www.bilibili.com",
            Accept: "application/json, text/plain, */*",
            ...(cookie ? { Cookie: cookie } : {}),
          }),
        },
        8000
      );
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        console.warn(`[bili] upstream HTTP ${res.status}: ${new URL(url).pathname}`);
        if ((res.status === 412 || res.status === 429) && attempt === 0) continue;
        return null;
      }
      const json = (await res.json()) as { code?: number; message?: string; data?: Record<string, unknown> };
      if (json && json.code === 0 && json.data) return json.data;
      const code = json?.code ?? 0;
      console.warn(`[bili] upstream code ${code} ${json?.message || ""}: ${new URL(url).pathname}`);
      if ((code === -412 || code === -403 || code === -509) && attempt === 0) continue;
      return null;
    } catch (e) {
      console.warn(`[bili] upstream error ${describeFetchError(e)}: ${new URL(url).pathname}`);
      return null;
    }
  }
  return null;
}

interface RawResolution {
  kind: ExternalVideoKind;
  platform: string;
  title?: string;
  durationSec?: number | null;
  coverUrl?: string;
  embedUrl?: string;
  streamUrl?: string;
  note?: string;
  linkNext?: string;
}

/** B 站图床统一升级 https，避免页面混合内容；其他来源（含本地测试图床）保持原协议 */
function upgradeBiliImage(raw: string): string {
  const s = String(raw || "").trim();
  return /^http:\/\/[^/]*hdslb\.com\//i.test(s) ? s.replace(/^http:\/\//i, "https://") : s;
}

export interface BilibiliViewPage {
  cid: number;
  page: number;
  part: string;
  duration: number;
  firstFrame: string;
}

export interface BilibiliView {
  bvid: string;
  aid: number;
  title: string;
  pic: string;
  videos: number;
  duration: number;
  pages: BilibiliViewPage[];
}

// 同一 BV 的多个分P在批量导入/播放时共用一份视频信息，避免 59 集重复请求 59 次 view
const BILI_VIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const biliViewCache = new Map<string, { at: number; view: BilibiliView }>();

/** 读取 B 站视频信息（含全部分P列表）；接口失败或非多P视频返回 null */
export async function fetchBilibiliView(
  query: { bvid?: string; aid?: string }
): Promise<BilibiliView | null> {
  const key = query.bvid ? `BV:${query.bvid}` : query.aid ? `AV:${query.aid}` : "";
  if (!key) return null;
  const hit = biliViewCache.get(key);
  if (hit && Date.now() - hit.at < BILI_VIEW_CACHE_TTL_MS) return hit.view;
  const q = query.bvid
    ? `bvid=${encodeURIComponent(query.bvid)}`
    : query.aid
    ? `aid=${encodeURIComponent(query.aid)}`
    : "";
  if (!q) return null;
  const data = await biliJson(`${BILIBILI_API_BASE}/x/web-interface/view?${q}`);
  if (!data || !Array.isArray(data.pages) || data.pages.length === 0) return null;
  const pages: BilibiliViewPage[] = (data.pages as Record<string, unknown>[]).map((p, idx) => ({
    cid: Number(p.cid || 0),
    page: Number(p.page || idx + 1),
    part: String(p.part || ""),
    duration: Number(p.duration || 0),
    firstFrame: upgradeBiliImage(String(p.first_frame || "")),
  }));
  const view: BilibiliView = {
    bvid: String(data.bvid || query.bvid || ""),
    aid: Number(data.aid || query.aid || 0),
    title: String(data.title || ""),
    pic: upgradeBiliImage(String(data.pic || "")),
    videos: Number(data.videos || pages.length),
    duration: Number(data.duration || 0),
    pages,
  };
  if (biliViewCache.size >= 60) biliViewCache.clear();
  biliViewCache.set(key, { at: Date.now(), view });
  return view;
}

const BILI_QUALITY_LABEL: Record<number, string> = {
  16: "360P",
  32: "480P",
  64: "720P",
  74: "720P60",
  80: "1080P",
  112: "1080P+",
  116: "1080P60",
  120: "4K",
  127: "4K/高码率",
};

async function resolveBilibili(hint: PlatformHint): Promise<RawResolution | null> {
  if (hint.bangumi) {
    const kind = hint.bangumi.startsWith("ep") ? "ep_id" : "season_id";
    const id = hint.bangumi.replace(/^(ep|ss)/i, "");
    return {
      kind: "embed",
      platform: "bilibili",
      embedUrl: `https://player.bilibili.com/player.html?${kind}=${encodeURIComponent(id)}&autoplay=0&danmaku=0&high_quality=1`,
      note: "B站番剧/剧集使用纯净内嵌播放",
    };
  }
  if (!hint.bvid && !hint.avid) return null;
  const view = await fetchBilibiliView({ bvid: hint.bvid, aid: hint.avid });
  if (!view) return null;
  const pages = view.pages;
  const p = Math.min(Math.max(1, hint.page || 1), Math.max(1, pages.length));
  const pageInfo = pages[p - 1];
  const cid = Number(pageInfo?.cid || 0);
  const bvid = view.bvid;
  const title = (view.title || pageInfo?.part || "").slice(0, 120);
  const durationRaw = Number(pageInfo?.duration || view.duration || 0);
  const durationSec = durationRaw > 0 ? Math.round(durationRaw) : null;
  const pic = view.pic;
  const embedUrl = bvid
    ? `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&page=${p}&high_quality=1&danmaku=0&autoplay=0`
    : "";
  if (view && bvid && cid) {
    // 先按最高可得档位（qn=127）请求 MP4 直链，再按需退回 HTML5 / qn=64 兜底；
    // 在返回 durl 的候选中按实际 quality 取最高档，老片源仍会回落到自身上限（如 qn=64）
    const bili = `bvid=${encodeURIComponent(bvid)}&cid=${cid}`;
    const paramSets = [
      `${bili}&qn=127&fnval=0&fnver=0&fourk=1`,
      `${bili}&qn=127&fnval=1&fnver=0&fourk=0&platform=html5&high_quality=1`,
      `${bili}&qn=64&fnval=1&fnver=0&fourk=0&platform=html5&high_quality=1`,
      `${bili}&qn=64&fnval=0&fnver=0&fourk=0`,
    ];
    let stream = "";
    let bestQuality = -1;
    for (const params of paramSets) {
      const play = await biliJson(`${BILIBILI_API_BASE}/x/player/playurl?${params}`);
      const durl = Array.isArray(play?.durl) ? (play.durl as Record<string, unknown>[]) : [];
      const candidate = String(durl[0]?.url || "");
      const quality = Number(play?.quality || 0);
      if (candidate && quality > bestQuality) {
        stream = candidate;
        bestQuality = quality;
      }
      // 匿名 MP4 durl 的 quality 即当前账号可得最高档，拿到 720P 及以上即结束，
      // 避免同一分集重复请求 playurl 加重 B 站 -412 风控
      if (bestQuality >= 64) break;
    }
    if (stream) {
      const label = BILI_QUALITY_LABEL[bestQuality] || (bestQuality > 0 ? `qn=${bestQuality}` : "");
      return {
        kind: "page",
        platform: "bilibili",
        title,
        durationSec,
        coverUrl: pic,
        embedUrl,
        streamUrl: stream,
        note: label
          ? `已按最高可用清晰度（${label}）解析 B 站视频源并代理输出，仅播放视频画面`
          : "播放时实时解析 B 站视频源并代理输出，仅播放视频画面",
      };
    }
  }
  if (embedUrl) {
    return {
      kind: "embed",
      platform: "bilibili",
      title,
      durationSec,
      coverUrl: pic,
      embedUrl,
      note: "未取到直链，将使用纯净内嵌播放（已关闭弹幕与推荐）",
    };
  }
  return null;
}

async function youtubeInfo(id: string): Promise<{ title: string; coverUrl: string }> {
  const fallbackCover = `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${id}`
      )}&format=json`,
      { headers: baseHeaders({ Accept: "application/json" }) },
      3500
    );
    if (res.ok) {
      const j = (await res.json()) as { title?: string; thumbnail_url?: string };
      return {
        title: String(j.title || "").slice(0, 120),
        coverUrl: String(j.thumbnail_url || fallbackCover),
      };
    }
    await res.body?.cancel().catch(() => {});
  } catch {
    // 网络不可达时忽略
  }
  return { title: "", coverUrl: fallbackCover };
}

// ---------- 优酷 / 土豆页面元信息（标题、封面、时长） ----------

async function youkuTudouInfo(
  pageUrl: string
): Promise<{ title: string; coverUrl: string; durationSec: number | null }> {
  const empty = { title: "", coverUrl: "", durationSec: null as number | null };
  try {
    const res = await fetchWithTimeout(
      pageUrl,
      { headers: baseHeaders({ Referer: `${new URL(pageUrl).origin}/` }) },
      8000
    );
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return empty;
    }
    const html = (await readLimited(res, MAX_HTML_BYTES)).toString("utf8");
    const parsed = parsePage(html, res.url || pageUrl);
    // 优酷/土豆页面在 JSON 中给出秒级时长（如 "duration":659.89）
    const rawSeconds = Number(
      html.match(/"duration"\s*:\s*"?(\d+(?:\.\d+)?)"?/)?.[1] || 0
    );
    const durationSec =
      rawSeconds > 0 && rawSeconds < 24 * 3600
        ? Math.round(rawSeconds)
        : parsed.durationSec;
    return { title: parsed.title, coverUrl: parsed.coverUrl, durationSec };
  } catch {
    return empty;
  }
}

// ---------- 央视网（tv.cctv.cn / cntv.cn）解析 ----------

export async function cctvApiJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetchWithTimeout(
      url,
      {
        headers: baseHeaders({
          Referer: "https://tv.cctv.cn/",
          Accept: "application/json, text/plain, */*",
        }),
      },
      8000
    );
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const text = (await readLimited(res, MAX_HTML_BYTES)).toString("utf8").trim();
    // 兼容 JSONP 包裹：cb({...}) / callback({...})
    const jsonp = text.match(/^[^(]+\(([\s\S]*)\)\s*;?$/);
    const json = JSON.parse(jsonp ? jsonp[1] : text) as Record<string, unknown>;
    return json && typeof json === "object" ? json : null;
  } catch {
    return null;
  }
}

interface HlsVariantQuality {
  bandwidth: number;
  width: number;
  height: number;
}

/** 解析 HLS master playlist 的码率档位，按「像素面积 → 带宽」打分 */
function parseHlsVariantQualities(text: string): HlsVariantQuality[] {
  const out: HlsVariantQuality[] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("#EXT-X-STREAM-INF:")) continue;
    const attrs = t.slice("#EXT-X-STREAM-INF:".length);
    const bandwidth = Number(attrs.match(/BANDWIDTH\s*=\s*(\d+)/i)?.[1] || 0);
    const res = attrs.match(/RESOLUTION\s*=\s*(\d+)\s*x\s*(\d+)/i);
    const width = Number(res?.[1] || 0);
    const height = Number(res?.[2] || 0);
    out.push({ bandwidth, width, height });
  }
  return out;
}

function hlsQualityScore(q: HlsVariantQuality): number {
  return q.width * q.height * 100000 + q.bandwidth;
}

/** 取一组 HLS 线路中画质最高且当前可访问的那一路（央视不同 CDN 提供的码率档位不同） */
async function bestHlsMaster(
  candidates: string[],
  referer = ""
): Promise<{ url: string; best: HlsVariantQuality | null } | null> {
  let fallback: { url: string; best: HlsVariantQuality | null } | null = null;
  for (const candidate of candidates) {
    try {
      const ref = referer || `${new URL(candidate).origin}/`;
      const res = await fetchWithTimeout(
        candidate,
        {
          headers: baseHeaders({
            Referer: ref,
            Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
          }),
        },
        6000
      );
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        continue;
      }
      const text = (await readLimited(res, MAX_PLAYLIST_BYTES)).toString("utf8");
      if (!text.trimStart().startsWith("#EXTM3U")) continue;
      const variants = parseHlsVariantQualities(text);
      const best =
        variants.length > 0
          ? variants.reduce((a, b) => (hlsQualityScore(b) > hlsQualityScore(a) ? b : a))
          : null;
      if (!fallback) fallback = { url: candidate, best };
      if (best && best.width >= 1280 && best.height >= 720) {
        return { url: candidate, best };
      }
    } catch {
      // 单条线路不可达时继续尝试下一条
    }
  }
  return fallback;
}

/**
 * 识别央视已知花屏坏线路：网宿 enc/enc2/h5e 与 hlsaudio 的部分片源 H.264 码流损坏，
 * 标准播放器（hls.js / ExoPlayer / AVPlayer）解出垂直彩条或纯灰花屏。
 * 历史库里如果存了这些线路，播放时必须自动回源纠正为腾讯云 /asp/hls/ 稳定线路。
 */
const CCTV_STREAM_HOST_SUFFIXES = [
  "cntv.cn",
  "cntv.com",
  "cctv.cn",
  "cdn20.com",
  "lxdns.com",
  "qcloudcdn.com",
  "kcdnvip.com",
];

export function isCctvBrokenStream(raw: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase();
    // 央视 CDN 包含 dhls2.cntv.cdn20.com 等以 cdn20.com 结尾的域名，
    // 不能只按 cntv.cn / cntv.com 后缀判断，否则 enc2 坏流会漏网
    if (!CCTV_STREAM_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`))) {
      return false;
    }
    return /\/asp\/(?:enc|enc2|h5e|hlsaudio)\/hls\//.test(path);
  } catch {
    return false;
  }
}

/** 从 TS 前若干字节的 H.264 SPS 解析编码宏块尺寸（裁剪前），用于区分高码率档是否回落到低清 */
function h264SpsSize(ts: Buffer): { width: number; height: number } | null {
  const scan = ts.subarray(0, Math.min(ts.length, 96 * 1024));
  const i4 = scan.indexOf(Buffer.from([0x00, 0x00, 0x00, 0x01, 0x67]));
  const i3 = scan.indexOf(Buffer.from([0x00, 0x00, 0x01, 0x67]));
  const spsStart = i4 >= 0 ? i4 + 4 : i3 >= 0 ? i3 + 3 : -1;
  if (spsStart < 0 || spsStart + 8 >= scan.length) return null;
  let next = scan.indexOf(Buffer.from([0x00, 0x00, 0x01]), spsStart);
  if (next < 0) next = Math.min(scan.length, spsStart + 512);
  const raw = scan.subarray(spsStart, next);
  // 去掉 H.264 防竞争字节 00 00 03 后得到 RBSP
  const sps: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (i >= 2 && raw[i - 2] === 0 && raw[i - 1] === 0 && raw[i] === 3) continue;
    sps.push(raw[i]);
  }
  const profile = sps[1];
  let bitPos = 32; // nal header + profile_idc + constraint flags + level_idc
  const readBit = (): number => {
    const byte = sps[bitPos >> 3];
    bitPos += 1;
    if (byte === undefined) return 0;
    return (byte >> (7 - ((bitPos - 1) & 7))) & 1;
  };
  const readBits = (n: number): number => {
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 2 + readBit();
    return v;
  };
  const readUe = (): number => {
    let zeros = 0;
    while (readBit() === 0 && zeros < 32) zeros++;
    return zeros === 0 ? 0 : 2 ** zeros - 1 + readBits(zeros);
  };
  try {
    readUe(); // seq_parameter_set_id
    if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].includes(profile)) {
      const chroma = readUe();
      if (chroma === 3) readBit();
      readUe(); // bit_depth_luma_minus8
      readUe(); // bit_depth_chroma_minus8
      readBit(); // qpprime_y_zero_transform_bypass_flag
      if (readBit()) {
        for (let i = 0; i < 8; i++) readBit(); // scaling matrix presence
      }
    }
    readUe(); // log2_max_frame_num_minus4
    const poc = readUe();
    if (poc === 0) readUe();
    else if (poc === 1) {
      readBit();
      readUe();
      readUe();
    }
    readUe(); // max_num_ref_frames
    readBit(); // gaps_in_frame_num_value_allowed_flag
    const widthMbs = readUe();
    const heightMbs = readUe();
    const frameOnly = readBit();
    if (!frameOnly) readBit();
    if (widthMbs <= 0 || heightMbs <= 0 || widthMbs > 512 || heightMbs > 512) return null;
    return {
      width: (widthMbs + 1) * 16,
      height: (heightMbs + 1) * 16 * (frameOnly ? 1 : 2),
    };
  } catch {
    return null;
  }
}

/** 腾讯云 /asp/hls/main/ 单档 master 往往只列 450 档，但同路径下存在更高码率档；
 *  实测 850 为 640x360、1200/2000 可能回落 450，因此按首片 SPS 真实分辨率择优。 */
async function bestStableCctvBitrate(
  primary: string,
  testable: (v: unknown) => string
): Promise<{ url: string; best: HlsVariantQuality | null }> {
  let u: URL;
  try {
    u = new URL(primary);
  } catch {
    return { url: primary, best: null };
  }
  const host = u.hostname.toLowerCase();
  if (!host.endsWith("qcloudcdn.com") && !host.endsWith("lxdns.com")) {
    return { url: primary, best: null };
  }
  const m = u.pathname.match(/^\/asp\/hls\/main\/(.+)\/main\.m3u8$/i);
  if (!m) return { url: primary, best: null };
  const tail = m[1];
  let best = { url: primary, best: null as HlsVariantQuality | null };
  const primaryRes = await fetchWithTimeout(
    primary,
    { headers: baseHeaders({ Referer: "https://tv.cctv.com/" }) },
    5000
  ).catch(() => null);
  if (primaryRes?.ok) {
    const text = (await readLimited(primaryRes, MAX_PLAYLIST_BYTES)).toString("utf8");
    const variants = parseHlsVariantQualities(text);
    const top = variants.length
      ? variants.reduce((a, b) => (hlsQualityScore(b) > hlsQualityScore(a) ? b : a))
      : null;
    if (top) best = { url: primary, best: top };
    else {
      await primaryRes.body?.cancel().catch(() => {});
    }
  }
  for (const br of [2000, 1200, 850]) {
    const candidate = `${u.origin}/asp/hls/${br}/${tail}/${br}.m3u8`;
    const testUrl = CCTV_API_BASE === DEFAULT_CCTV_API_BASE ? candidate : testable(candidate);
    try {
      const res = await fetchWithTimeout(
        testUrl,
        {
          headers: baseHeaders({
            Referer: "https://tv.cctv.com/",
            Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
          }),
        },
        4500
      );
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        continue;
      }
      const text = (await readLimited(res, MAX_PLAYLIST_BYTES)).toString("utf8");
      const segLine = text
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find((s) => s && !s.startsWith("#") && /\.ts(?:[?#]|$)/i.test(s));
      if (!segLine) continue;
      const segUrl = absUrl(segLine, testUrl);
      const seg = await fetchWithTimeout(
        segUrl,
        {
          headers: baseHeaders({ Referer: "https://tv.cctv.com/", Range: "bytes=0-98303" }),
        },
        4500
      );
      if (!seg.ok) {
        await seg.body?.cancel().catch(() => {});
        continue;
      }
      const buf = Buffer.from(await readLimited(seg, 96 * 1024));
      const size = h264SpsSize(buf);
      const area = size ? size.width * size.height : 0;
      const bandwidth = br * 1000;
      const bestArea = best.best ? best.best.width * best.best.height : 0;
      const bestBw = best.best ? best.best.bandwidth : 0;
      if (area > bestArea || (area === bestArea && area > 0 && bandwidth > bestBw)) {
        best = {
          url: candidate,
          best: { width: size?.width || 0, height: size?.height || 0, bandwidth },
        };
      }
    } catch {
      // 单档探测失败时继续下一个候选
    }
  }
  // 候选档的 SPS 为裁剪前宏块尺寸，仅用于内部面积比较；对外标注用码率，避免显示 640×368 这类非显示尺寸
  return {
    url: best.url,
    best:
      best.url === primary
        ? best.best
        : { width: 0, height: 0, bandwidth: best.best?.bandwidth || 0 },
  };
}

async function resolveCctv(
  hint: PlatformHint,
  pageUrl: string
): Promise<RawResolution | null> {
  let guid = hint.cctvGuid || "";
  if (!guid) {
    try {
      const u = new URL(pageUrl);
      const pageFetchUrl =
        CCTV_API_BASE === DEFAULT_CCTV_API_BASE
          ? pageUrl
          : `${CCTV_API_BASE}${u.pathname}${u.search}`;
      const res = await fetchWithTimeout(
        pageFetchUrl,
        { headers: baseHeaders({ Referer: `${u.origin}/` }) },
        9000
      );
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        return null;
      }
      const html = (await readLimited(res, MAX_HTML_BYTES)).toString("utf8");
      // 只认 var guid = "<32位hex>"：parentGuid 是整期节目，guid_Ad_VideoCode 是广告位变量
      // 保留原始大小写：央视 getHttpVideoInfo.do 对 pid 大小写敏感
      guid =
        html.match(/\bvar\s+guid\s*=\s*["']([0-9a-f]{32})["']/i)?.[1] || "";
    } catch {
      return null;
    }
  }
  if (!guid) return null;

  const info = await cctvApiJson(
    `${CCTV_API_BASE}/api/getHttpVideoInfo.do?pid=${encodeURIComponent(guid)}`
  );
  if (!info || info.ack === "no" || info.status === "004") return null;
  const video =
    info.video && typeof info.video === "object"
      ? (info.video as Record<string, unknown>)
      : {};
  const manifest =
    info.manifest && typeof info.manifest === "object"
      ? (info.manifest as Record<string, unknown>)
      : {};
  const absolute = (v: unknown) =>
    typeof v === "string" ? absUrl(v, "https://tv.cctv.cn/") : "";
  // 离线测试时把 manifest 中的上游地址也映射到模拟服务，避免测试直连真实 CDN
  const testable = (v: unknown): string => {
    const raw = absolute(v);
    if (!raw || CCTV_API_BASE === DEFAULT_CCTV_API_BASE) return raw;
    try {
      const u = new URL(raw);
      return `${CCTV_API_BASE}${u.pathname}${u.search}`;
    } catch {
      return raw;
    }
  };
  // 实测：info.hls_url（腾讯云 /asp/hls/）虽只有 480x270，但码流标准、三端解码正常；
  // manifest 中网宿 h5e/enc/enc2 等高清线路的部分片源 H.264 码流损坏，
  // 标准播放器（hls.js / ExoPlayer / AVPlayer）解出垂直彩条花屏（ffmpeg 亦报
  // "top block unavailable for requested intra mode"）。默认优先稳定的 hls_url，
  // 仅在显式开启 BABY_CCTV_PREFER_HD=1 时才按最高清线路择优。
  const preferHd = process.env.BABY_CCTV_PREFER_HD === "1";
  const candidates = [
    testable(manifest.hls_enc2_url),
    testable(manifest.hls_h5e_url),
    testable(manifest.hls_enc_url),
    testable(manifest.hls_audio_url),
    absolute(info.hls_url),
    absolute(video.url),
  ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);
  const primary = absolute(info.hls_url);
  let stream = "";
  let chosen: { url: string; best: HlsVariantQuality | null } | null = null;
  if (preferHd) {
    // 即使显式开启高清偏好，也排除码流损坏的 enc/h5e/enc2 线路，避免花屏
    const safe = candidates.filter((c) => !isCctvBrokenStream(c));
    chosen = await bestHlsMaster(safe.length ? safe : [primary], "https://tv.cctv.cn/");
    stream = chosen?.url || primary || candidates[0] || "";
  } else {
    // 先验证 hls_url（腾讯云 /asp/hls/ 稳定线路）可用，并在同线路下择优可用最高实际码率；
    // 不可达时再退回 bestHlsMaster 选路，保证至少可播
    if (primary) {
      try {
        const probe = await fetchWithTimeout(
          primary,
          { headers: baseHeaders({ Referer: "https://tv.cctv.cn/" }) },
          6000
        );
        if (probe.ok) {
          await probe.body?.cancel().catch(() => {});
          chosen = await bestStableCctvBitrate(primary, testable);
          stream = chosen?.url || primary;
        } else {
          await probe.body?.cancel().catch(() => {});
        }
      } catch {
        // 主线路不可达，继续尝试备选
      }
    }
    if (!stream) {
      chosen = await bestHlsMaster(
        candidates.filter((c) => !isCctvBrokenStream(c)),
        "https://tv.cctv.cn/"
      );
      stream = chosen?.url || candidates[0] || "";
    }
    if (stream && !isCctvBrokenStream(stream)) {
      // 备用稳定线路也可能是只列 450 档的 /asp/hls/main/，同样按真实分辨率择优
      const refined = await bestStableCctvBitrate(stream, testable);
      if (refined.url !== stream) {
        stream = refined.url;
        chosen = refined.best ? { url: refined.url, best: refined.best } : chosen;
      }
    }
  }
  if (!stream) return null;
  const totalRaw = Number(video.totalLength || 0);
  const durationSec =
    Number.isFinite(totalRaw) && totalRaw > 0 ? Math.round(totalRaw) : null;
  const quality = chosen?.best
    ? chosen.best.width > 0 && chosen.best.height > 0
      ? `${chosen.best.width}×${chosen.best.height}`
      : `${Math.round(chosen.best.bandwidth / 1000)}kbps`
    : "";
  return {
    kind: "hls",
    platform: "cctv",
    title: String(info.title || hint.cctvVid || "").slice(0, 120),
    durationSec,
    coverUrl: absolute(info.image),
    streamUrl: stream,
    note: quality
      ? `已从央视网视频信息接口解析出 ${quality} 稳定 HLS 源，播放时仅输出最高清码率并由服务端代理`
      : "已从央视网视频信息接口解析出稳定兼容的 HLS 源，播放时由服务端代理输出",
  };
}

// ---------- 通用网页抽取 ----------

interface ParsedPage {
  title: string;
  coverUrl: string;
  durationSec: number | null;
  directCandidates: string[];
  embedCandidates: string[];
  linkNext: string;
}

function htmlAttr(tag: string, name: string): string {
  const m = tag.match(
    new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")
  );
  return decodeEscaped(m?.[1] ?? m?.[2] ?? m?.[3] ?? "").trim();
}

function parseIsoDuration(raw: string): number | null {
  const m = raw
    .trim()
    .match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (!m) return null;
  const sec =
    Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  return sec > 0 ? Math.max(1, Math.round(sec)) : null;
}

/**
 * 解析 macCMS（苹果 CMS）播放页里的 `player_aaaa = {...}` 脚本变量。
 * 这类站点（大量影视采集站）把 m3u8/mp4 与下一集链接藏在脚本变量里，页面没有 og:video 或 <video>。
 */
function parseMacPlayerData(html: string): Record<string, unknown> | null {
  const m = html.match(/player_aaaa\s*=\s*\{/i);
  if (!m || m.index === undefined) return null;
  const start = html.indexOf("{", m.index);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return null;
  try {
    const data = JSON.parse(html.slice(start, end + 1));
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function extractMacPlayerUrls(html: string): string[] {
  const data = parseMacPlayerData(html);
  if (!data) return [];
  // encrypt 非 0 时 url 经过站点私有加密，无法直接使用
  if (Number(data.encrypt ?? 0) !== 0) return [];
  return typeof data.url === "string" && data.url.trim() ? [data.url.trim()] : [];
}

/** 播放页脚本中的下一集链接（如 /vodplay/63381-1-13.html），用于重建包装链接的 next 参数 */
function extractMacPlayerLinkNext(html: string, baseUrl: string): string {
  const data = parseMacPlayerData(html);
  if (!data || Number(data.encrypt ?? 0) !== 0) return "";
  const raw = typeof data.link_next === "string" ? data.link_next.trim() : "";
  return raw ? absUrl(raw, baseUrl) : "";
}

export interface MacPlayerPageInfo {
  pageUrl: string;
  title: string; // 清理后的页面标题（如「动漫《数字积木第五季》第01集在线观看」）
  vodName: string;
  mediaUrl: string; // 本集真实视频源
  linkNext: string; // 下一集页面（绝对地址）
  nid: number | null;
  sid: number | null;
  from: string;
  coverUrl: string;
}

function cleanMacPageTitle(raw: string): string {
  let t = decodeEscaped(raw.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  // 去掉末尾「-站点名」后缀（macCMS 页面标题通常为「…在线观看-影视大全」）
  t = t.replace(/((?:在线观看|在线播放|免费观看|高清完整版|完整版))\s*[-_|—].*$/, "$1");
  return t.trim().slice(0, 120);
}

/** 提取并清理网页 <title>（去掉末尾「-站点名」后缀） */
export function extractMacPageTitle(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? cleanMacPageTitle(m[1]) : "";
}

/** 解析 macCMS 播放页 HTML 中的本集视频源、下一集链接、标题与封面（纯函数，不发起请求） */
export function parseMacPlayerPage(html: string, pageUrl: string): MacPlayerPageInfo | null {
  const data = parseMacPlayerData(html);
  if (!data) return null;
  if (Number(data.encrypt ?? 0) !== 0) return null;
  const page = absUrl(pageUrl, pageUrl) || pageUrl;
  const rawMedia = typeof data.url === "string" ? decodeEscaped(data.url).trim() : "";
  const mediaUrl = absUrl(rawMedia, page);
  if (!mediaUrl) return null;
  const linkNext =
    typeof data.link_next === "string" && data.link_next.trim()
      ? absUrl(data.link_next, page)
      : "";
  const vodData =
    data.vod_data && typeof data.vod_data === "object"
      ? (data.vod_data as Record<string, unknown>)
      : {};
  const vodName =
    typeof vodData.vod_name === "string" ? decodeEscaped(vodData.vod_name).trim() : "";
  const title = extractMacPageTitle(html);
  let coverUrl = "";
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = (htmlAttr(tag, "property") || htmlAttr(tag, "name")).toLowerCase();
    if (key === "og:image") {
      coverUrl = absUrl(htmlAttr(tag, "content"), page);
      if (coverUrl) break;
    }
  }
  if (!coverUrl) {
    const img = html.match(/<img\b[^>]*\bdata-src\s*=\s*["']([^"']+)["']/i);
    if (img) {
      const c = absUrl(img[1], page);
      if (c && /\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(c)) coverUrl = c;
    }
  }
  const nidRaw = Number(data.nid);
  const sidRaw = Number(data.sid);
  return {
    pageUrl: page,
    title,
    vodName,
    mediaUrl,
    linkNext,
    nid: Number.isInteger(nidRaw) && nidRaw > 0 ? nidRaw : null,
    sid: Number.isInteger(sidRaw) && sidRaw > 0 ? sidRaw : null,
    from: typeof data.from === "string" ? data.from : "",
    coverUrl,
  };
}

export interface HtmlFetchDetail {
  doc: { html: string; url: string } | null;
  status?: number;
  /** 抓取失败原因（超时 / HTTP 状态码 / 非 HTML / 内容为空等），用于向后台暴露诊断信息 */
  error?: string;
}

/** 抓取外站 HTML 并附带失败原因（网络错误与 5xx/429 自动重试一次） */
export async function fetchHtmlDocumentDetail(
  rawUrl: string,
  timeoutMs = 10000
): Promise<HtmlFetchDetail> {
  const url = absUrl(rawUrl, rawUrl);
  if (!url) return { doc: null, error: "链接不合法" };
  let origin = "";
  try {
    origin = `${new URL(url).origin}/`;
  } catch {
    origin = "";
  }
  const headers = baseHeaders(origin ? { Referer: origin } : {});
  let lastStatus: number | undefined;
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 400));
    let res: Response;
    try {
      res = await fetchWithTimeout(url, { headers }, timeoutMs);
    } catch (e) {
      lastErr = describeFetchError(e);
      continue;
    }
    lastStatus = res.status;
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      lastErr = `HTTP ${res.status}`;
      if (res.status === 429 || res.status >= 500) continue;
      return { doc: null, status: res.status, error: lastErr };
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (
      ct &&
      !ct.includes("text/html") &&
      !ct.includes("application/xhtml") &&
      !ct.includes("text/plain")
    ) {
      await res.body?.cancel().catch(() => {});
      return {
        doc: null,
        status: res.status,
        error: `返回的不是 HTML 页面（Content-Type: ${ct}）`,
      };
    }
    const buf = await readLimited(res, MAX_HTML_BYTES);
    if (buf.length === 0) {
      lastErr = "返回内容为空";
      continue;
    }
    return { doc: { html: buf.toString("utf8"), url: res.url || url }, status: res.status };
  }
  return { doc: null, status: lastStatus, error: lastErr || "请求失败" };
}

/** 抓取外站 HTML 文档（限制大小与超时，带桌面 UA 与来源站 Referer） */
export async function fetchHtmlDocument(
  rawUrl: string,
  timeoutMs = 10000
): Promise<{ html: string; url: string } | null> {
  return (await fetchHtmlDocumentDetail(rawUrl, timeoutMs)).doc;
}

function parsePage(html: string, baseUrl: string): ParsedPage {
  const metas = new Map<string, string>();
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = (
      htmlAttr(tag, "property") ||
      htmlAttr(tag, "name") ||
      htmlAttr(tag, "itemprop")
    ).toLowerCase();
    const content = htmlAttr(tag, "content");
    if (key && content && !metas.has(key)) metas.set(key, content);
  }

  let title = metas.get("og:title") || metas.get("twitter:title") || "";
  if (!title) {
    const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (tm) title = decodeEscaped(tm[1].replace(/<[^>]+>/g, "")).trim();
  }
  title = title.replace(/\s+/g, " ").slice(0, 120);

  const coverUrl = absUrl(
    metas.get("og:image") || metas.get("twitter:image") || "",
    baseUrl
  );

  let durationSec: number | null = null;
  const durRaw =
    metas.get("og:video:duration") ||
    metas.get("video:duration") ||
    metas.get("duration") ||
    "";
  if (durRaw) {
    if (/^PT/i.test(durRaw)) durationSec = parseIsoDuration(durRaw);
    else {
      const n = Number(durRaw);
      if (Number.isFinite(n) && n > 0 && n < 24 * 3600) durationSec = Math.round(n);
    }
  }
  if (!durationSec) {
    const iso = html.match(/"duration"\s*:\s*"(PT[^"]+)"/);
    if (iso) durationSec = parseIsoDuration(iso[1]);
  }

  const direct: string[] = [];
  const seen = new Set<string>();
  const addDirect = (raw: string) => {
    const abs = absUrl(raw, baseUrl);
    if (!abs || seen.has(abs)) return;
    if (/\.(?:js|css|png|jpe?g|webp|gif|svg|ico|json|html?|php)(?:[?#]|$)/i.test(abs)) return;
    seen.add(abs);
    direct.push(abs);
  };

  for (const key of [
    "og:video",
    "og:video:url",
    "og:video:secure_url",
    "twitter:player:stream",
  ]) {
    const v = metas.get(key);
    if (v) addDirect(v);
  }
  for (const m of html.matchAll(
    /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi
  )) {
    const block = decodeEscaped(m[1]);
    for (const vm of block.matchAll(/"contentUrl"\s*:\s*"([^"]+)"/g)) {
      addDirect(vm[1]);
    }
  }
  for (const m of html.matchAll(/<(?:video|source)\b[^>]*>/gi)) {
    const src = htmlAttr(m[0], "src");
    if (src) addDirect(src);
    const dataSrc = htmlAttr(m[0], "data-src");
    if (dataSrc) addDirect(dataSrc);
  }
  const keyPatterns = [
    /"play_addr"\s*:\s*\{[\s\S]{0,400}?"url_list"\s*:\s*\[\s*"([^"]+)"/g,
    /"playAddr"\s*:\s*\{[\s\S]{0,400}?"url_list"\s*:\s*\[\s*"([^"]+)"/g,
    /"(?:mainM3u8|hlsUrl|m3u8Url|masterUrl|playUrl|play_url|playApi|videoUrl|video_url|srcUrl|contentUrl)"\s*:\s*"([^"]+)"/g,
  ];
  for (const re of keyPatterns) {
    for (const m of html.matchAll(re)) addDirect(decodeEscaped(m[1]));
  }
  // macCMS 播放页：player_aaaa.url 直接给出 m3u8 / mp4 地址
  for (const u of extractMacPlayerUrls(html)) addDirect(u);

  const embeds: string[] = [];
  const embedSeen = new Set<string>();
  const addEmbed = (raw: string) => {
    const abs = absUrl(raw, baseUrl);
    if (!abs || embedSeen.has(abs)) return;
    embedSeen.add(abs);
    embeds.push(abs);
  };
  for (const key of ["og:video:iframe", "twitter:player", "embedurl"]) {
    const v = metas.get(key);
    if (v) addEmbed(v);
  }
  for (const m of html.matchAll(/<iframe\b[^>]*>/gi)) {
    const src = htmlAttr(m[0], "src");
    if (src) addEmbed(src);
    const dataSrc = htmlAttr(m[0], "data-src");
    if (dataSrc) addEmbed(dataSrc);
  }

  return {
    title,
    coverUrl,
    durationSec,
    directCandidates: direct,
    embedCandidates: embeds,
    linkNext: extractMacPlayerLinkNext(html, baseUrl),
  };
}

// ---------- 播放器包装链接（视频源在查询参数里） ----------

interface WrappedMediaInfo {
  media: string;
  title: string;
  referer: string;
}

const WRAP_MEDIA_KEYS = new Set([
  "v", "url", "src", "u", "play", "playurl", "video", "videourl",
  "m3u8", "file", "source", "target", "link", "stream",
]);

function isMediaUrlValue(value: string): boolean {
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const u = new URL(value);
    return HLS_EXT.test(u.pathname) || MEDIA_EXT.test(u.pathname);
  } catch {
    return HLS_EXT.test(value) || MEDIA_EXT.test(value);
  }
}

/**
 * 识别「播放器包装链接」：如 dqplayer 的
 * `/player/analysis.php?v=<m3u8>&next=<来源页>&tittle=<标题>` 或 `/player/?url=<m3u8>`。
 * 视频源就在查询参数里，直接提取即可，无需再抓一层播放器页面（JS 渲染页也抓不到）。
 */
function extractWrappedMedia(u: URL): WrappedMediaInfo | null {
  let title = "";
  let referer = "";
  const pairs: Array<[string, string]> = [];
  for (const [rawKey, rawValue] of u.searchParams) {
    let value = rawValue.trim();
    // 兼容二次编码的参数值（%253A%252F%252F）
    if (!/^https?:\/\//i.test(value) && /%3a%2f%2f/i.test(value)) {
      try {
        value = decodeURIComponent(value).trim();
      } catch {
        // 保留原值
      }
    }
    const key = rawKey.toLowerCase();
    pairs.push([key, value]);
    if (!title && (key === "tittle" || key === "title" || key === "name")) {
      title = decodeEscaped(value)
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
    }
    if (!referer && (key === "next" || key === "ref" || key === "referer" || key === "referrer")) {
      try {
        const nu = new URL(value);
        if (nu.protocol === "http:" || nu.protocol === "https:") referer = `${nu.origin}/`;
      } catch {
        // ignore
      }
    }
  }
  let media = "";
  for (const [key, value] of pairs) {
    if (WRAP_MEDIA_KEYS.has(key) && isMediaUrlValue(value)) {
      media = value;
      break;
    }
  }
  if (!media) {
    for (const [, value] of pairs) {
      if (isMediaUrlValue(value)) {
        media = value;
        break;
      }
    }
  }
  // 无扩展名的视频源：仅在链接本身像播放器解析页时，取 v/url/src/u 参数交给通行性校验
  if (
    !media &&
    /(?:^|\/)(?:player|analysis|parse|play)(?:\/|\.php|$)/i.test(u.pathname)
  ) {
    for (const [key, value] of pairs) {
      if ((key === "v" || key === "url" || key === "src" || key === "u") && /^https?:\/\//i.test(value)) {
        media = value;
        break;
      }
    }
  }
  if (!media) return null;
  return { media, title, referer };
}

function mediaFileName(url: string): string {
  try {
    const raw = new URL(url).pathname.split("/").filter(Boolean).pop() || "";
    return decodeURIComponent(raw).slice(0, 120);
  } catch {
    return "";
  }
}

type CandidateCheck =
  | { ok: true; kind: "direct" | "hls" }
  | { ok: false; dead?: boolean };

async function inspectMediaCandidate(
  candidate: string,
  referer: string
): Promise<CandidateCheck> {
  if (!/^https?:\/\//i.test(candidate)) return { ok: false };
  // 不能只看扩展名：失效 / 被防盗链拒绝的 .m3u8 若直接当可用源保存，三端都会「视频加载失败」。
  // 这里实际请求一次，并按「来源页 Referer → 空 Referer」重试。
  const referers = referer ? [referer, ""] : [""];
  let dead = false;
  for (const ref of referers) {
    try {
      const res = await fetchWithTimeout(
        candidate,
        {
          headers: baseHeaders({
            ...(ref ? { Referer: ref } : {}),
            Accept: "*/*",
            Range: "bytes=0-4095",
            "Accept-Encoding": "identity",
          }),
        },
        7000
      );
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      const finalUrl = res.url || candidate;
      if (!res.ok && res.status !== 206) {
        // 明确不存在（404 / 410）视为死链；403 / 5xx 可能是防盗链或临时故障，保留为未校验候选
        if (res.status === 404 || res.status === 410) dead = true;
        await res.body?.cancel().catch(() => {});
        continue;
      }
      if (ct.includes("mpegurl") || HLS_EXT.test(finalUrl)) {
        await res.body?.cancel().catch(() => {});
        return { ok: true, kind: "hls" };
      }
      if (ct.startsWith("video/") || MEDIA_EXT.test(finalUrl)) {
        await res.body?.cancel().catch(() => {});
        return { ok: true, kind: "direct" };
      }
      const buf = await readLimited(res, 4096);
      const head = buf.subarray(0, 64).toString("latin1");
      if (head.includes("#EXTM3U")) return { ok: true, kind: "hls" };
      if (buf.length >= 12 && buf.toString("latin1", 4, 8) === "ftyp") {
        return { ok: true, kind: "direct" };
      }
      if (buf.length >= 4 && buf.readUInt32BE(0) === 0x1a45dfa3) {
        return { ok: true, kind: "direct" };
      }
      // 200 但既不是播放列表也不是视频（常见于错误页 / 解析失败提示页），视为死链
      dead = true;
    } catch {
      // 换下一种 Referer 策略再试
    }
  }
  return dead ? { ok: false, dead: true } : { ok: false };
}

// ---------- 解析主流程 ----------

/** 跟随短链/跳转地址，返回最终 URL（失败时返回原地址） */
export async function followLinkRedirects(url: string): Promise<string> {
  try {
    const res = await fetchWithTimeout(
      url,
      { headers: baseHeaders({ Referer: `${new URL(url).origin}/` }) },
      8000
    );
    const finalUrl = res.url || url;
    await res.body?.cancel().catch(() => {});
    return finalUrl;
  } catch {
    return url;
  }
}

interface ResolveOptions {
  saveCover?: boolean;
  /** 播放期补解析只需拿到视频源地址，跳过耗时的时长探测，避免拖慢起播甚至触发播放器超时 */
  probeDuration?: boolean;
}

async function resolveCore(input: string, opts: ResolveOptions = {}): Promise<ResolvedExternalVideo> {
  let normalized = extractUrl(input);
  let u = new URL(normalized);
  let hint = detectPlatform(u);

  const needsShortResolve =
    (hint.platform === "bilibili" && !hint.bvid && !hint.avid && !hint.bangumi) ||
    (hint.platform === "douyin" && !hint.douyinId) ||
    (hint.platform === "tencent" && !hint.tencentId) ||
    (hint.platform === "youku" && !hint.youkuId) ||
    (hint.platform === "tudou" && !hint.youkuId);
  if (needsShortResolve && /^https?:$/.test(u.protocol)) {
    const finalUrl = await followLinkRedirects(normalized);
    if (finalUrl && finalUrl !== normalized) {
      normalized = finalUrl;
      u = new URL(normalized);
      hint = detectPlatform(u);
    }
  }

  let raw: RawResolution | null = null;

  // 1) 已知平台专用解析
  if (hint.platform === "youtube" && hint.youtubeId) {
    const info = await youtubeInfo(hint.youtubeId);
    raw = {
      kind: "embed",
      platform: "youtube",
      title: info.title,
      coverUrl: info.coverUrl,
      embedUrl: youtubeEmbedUrl(hint.youtubeId),
      note: "YouTube 通过纯净内嵌播放（已关闭推荐与平台标识，仅显示视频画面）",
    };
  } else if (hint.platform === "bilibili") {
    raw = await resolveBilibili(hint);
  } else if (hint.platform === "tencent" && hint.tencentId) {
    raw = {
      kind: "embed",
      platform: "tencent",
      embedUrl: `https://v.qq.com/txp/iframe/player.html?vid=${encodeURIComponent(
        hint.tencentId
      )}&autoplay=0`,
      note: "腾讯视频通过纯净内嵌播放，仅显示视频画面",
    };
  } else if (
    (hint.platform === "youku" || hint.platform === "tudou") &&
    hint.youkuId
  ) {
    const info = await youkuTudouInfo(normalized);
    raw = {
      kind: "embed",
      platform: hint.platform,
      title: info.title,
      durationSec: info.durationSec,
      coverUrl: info.coverUrl,
      // vid 仅含 [A-Za-z0-9=]，'=' 在路径中合法；保留原始 '=' 以兼容优酷播放器
      embedUrl: `https://player.youku.com/embed/${hint.youkuId}?autoplay=0`,
      note:
        hint.platform === "tudou"
          ? "土豆视频已并入优酷，使用优酷纯净内嵌播放（仅显示视频画面）"
          : "优酷通过纯净内嵌播放，仅显示视频画面",
    };
  } else if (hint.platform === "douyin" && hint.douyinId) {
    raw = {
      kind: "embed",
      platform: "douyin",
      embedUrl: `https://open.douyin.com/player/video?vid=${encodeURIComponent(
        hint.douyinId
      )}&autoplay=0`,
      note: "抖音通过纯净内嵌播放，仅显示视频画面",
    };
  } else if (
    hint.platform === "cctv" &&
    (hint.cctvGuid || hint.cctvVid) &&
    !HLS_EXT.test(u.pathname) &&
    !MEDIA_EXT.test(u.pathname)
  ) {
    raw = await resolveCctv(hint, normalized);
  }

  // 2) 直链 / HLS 扩展名
  if (!raw) {
    const extKind: "hls" | "direct" | "" = HLS_EXT.test(u.pathname)
      ? "hls"
      : MEDIA_EXT.test(u.pathname)
      ? "direct"
      : "";
    if (extKind) {
      const referer = platformReferer(hint.platform, normalized);
      const durationSec =
        opts.probeDuration === false
          ? null
          : await probeRemoteDuration(normalized, referer, extKind === "hls");
      raw = {
        kind: extKind,
        platform: hint.platform,
        title: decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "").slice(0, 120),
        durationSec,
        streamUrl: normalized,
        note:
          extKind === "hls"
            ? "HLS 流由服务端代理并改写分片地址，仅输出视频源"
            : "视频直链由服务端代理转发（自动补齐请求头与 Range）",
      };
    }
  }

  // 2.5) 播放器包装链接：视频源在查询参数里（dqplayer 等），直接提取并校验，不再抓播放器页面
  if (!raw) {
    const wrapped = extractWrappedMedia(u);
    if (wrapped) {
      const referer = wrapped.referer || `${u.origin}/`;
      const fallbackTitle = wrapped.title || mediaFileName(wrapped.media);
      const check = await inspectMediaCandidate(wrapped.media, referer);
      if (check.ok) {
        const isHls = check.kind === "hls";
        const durationSec =
          opts.probeDuration === false
            ? null
            : await probeRemoteDuration(wrapped.media, referer, isHls);
        raw = {
          kind: isHls ? "hls" : "direct",
          platform: hint.platform,
          title: fallbackTitle,
          durationSec,
          streamUrl: wrapped.media,
          note: "已从播放器链接参数提取视频源，播放时由服务端代理输出",
        };
      } else if (!check.dead && HLS_EXT.test(wrapped.media)) {
        // 403 / 5xx / 网络受限时保留未校验的 HLS 源，客户端可直连回退
        raw = {
          kind: "hls",
          platform: hint.platform,
          title: fallbackTitle,
          durationSec: null,
          streamUrl: wrapped.media,
          note: "已从播放器链接参数提取 HLS 视频源（暂未校验连通性），播放时由服务端代理或客户端直连",
        };
      }
    }
  }

  // 3) 通用探测：未知资源或网页链接
  if (!raw) {
    let res: Response | null = null;
    try {
      res = await fetchWithTimeout(
        normalized,
        { headers: baseHeaders({ Referer: `${u.origin}/` }) },
        10000
      );
    } catch {
      res = null;
    }
    if (!res) {
      throw new VideoResolveError("链接无法访问，请检查网络或链接是否正确");
    }
    if (!res.ok && res.status >= 400) {
      await res.body?.cancel().catch(() => {});
      throw new VideoResolveError(`链接无法访问（HTTP ${res.status}）`);
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const finalUrl = res.url || normalized;
    const isHtml = ct.includes("text/html") || ct.includes("application/xhtml") || ct === "";
    if (!isHtml) {
      if (ct.startsWith("video/") || ct.includes("mpegurl")) {
        await res.body?.cancel().catch(() => {});
        const isHls = ct.includes("mpegurl") || HLS_EXT.test(finalUrl);
        const referer = `${u.origin}/`;
        const durationSec =
          opts.probeDuration === false
            ? null
            : await probeRemoteDuration(finalUrl, referer, isHls);
        raw = {
          kind: isHls ? "hls" : "direct",
          platform: hint.platform,
          title: decodeURIComponent(
            new URL(finalUrl).pathname.split("/").filter(Boolean).pop() || ""
          ).slice(0, 120),
          durationSec,
          streamUrl: finalUrl,
          note: isHls ? "HLS 流由服务端代理并改写分片地址" : "视频资源由服务端代理转发",
        };
      } else {
        const buf = await readLimited(res, 4096);
        const head = buf.subarray(0, 64).toString("latin1");
        const isHls = head.includes("#EXTM3U");
        const isMp4 = buf.length >= 12 && buf.toString("latin1", 4, 8) === "ftyp";
        const isWebm = buf.length >= 4 && buf.readUInt32BE(0) === 0x1a45dfa3;
        if (isHls || isMp4 || isWebm) {
          const referer = `${u.origin}/`;
          const durationSec =
            opts.probeDuration === false
              ? null
              : await probeRemoteDuration(finalUrl, referer, isHls);
          raw = {
            kind: isHls ? "hls" : "direct",
            platform: hint.platform,
            durationSec,
            streamUrl: finalUrl,
            note: isHls ? "HLS 流由服务端代理并改写分片地址" : "视频资源由服务端代理转发",
          };
        } else {
          throw new VideoResolveError(
            "该链接不是可识别的视频资源（需要 MP4 / WebM / M3U8 或平台视频页面）"
          );
        }
      }
    } else {
      const html = (await readLimited(res, MAX_HTML_BYTES)).toString("utf8");
      const parsed = parsePage(html, finalUrl);
      const pageReferer = `${u.origin}/`;
      // 与来源页同域取不到的 m3u8 仍先记下来：客户端可直连回退，避免整条分集因服务端网络问题无法入库
      let unverifiedHls = "";
      const firstEmbed = (): string => {
        for (const em of parsed.embedCandidates) {
          const clean = cleanEmbedUrl(em);
          if (clean) return clean;
        }
        return "";
      };
      for (const candidate of parsed.directCandidates.slice(0, 8)) {
        const check = await inspectMediaCandidate(candidate, pageReferer);
        if (!check.ok) {
          if (!unverifiedHls && !check.dead && HLS_EXT.test(candidate)) unverifiedHls = candidate;
          continue;
        }
        const durationSec =
          parsed.durationSec ??
          (opts.probeDuration === false
            ? null
            : await probeRemoteDuration(candidate, pageReferer, check.kind === "hls"));
        raw = {
          kind: "page",
          platform: hint.platform || "generic",
          title: parsed.title,
          durationSec,
          coverUrl: parsed.coverUrl,
          embedUrl: firstEmbed(),
          streamUrl: candidate,
          note: "已从网页解析出视频源，播放时由服务端代理输出",
          linkNext: parsed.linkNext,
        };
        break;
      }
      if (!raw && unverifiedHls) {
        raw = {
          kind: "page",
          platform: hint.platform || "generic",
          title: parsed.title,
          durationSec: parsed.durationSec,
          coverUrl: parsed.coverUrl,
          embedUrl: firstEmbed(),
          streamUrl: unverifiedHls,
          note: "已从网页解析出视频源（暂未校验连通性），播放时尝试服务端代理或客户端直连",
          linkNext: parsed.linkNext,
        };
      }
      if (!raw) {
        const clean = firstEmbed();
        if (clean) {
          raw = {
            kind: "embed",
            platform: hint.platform || "generic",
            title: parsed.title,
            durationSec: parsed.durationSec,
            coverUrl: parsed.coverUrl,
            embedUrl: clean,
            note: "未解析出视频直链，使用纯净内嵌播放（仅显示视频画面）",
            linkNext: parsed.linkNext,
          };
        }
      }
      if (!raw) {
        throw new VideoResolveError(
          "未能从该网页解析出视频源或可内嵌播放器，请改用视频直链（.mp4 / .m3u8）"
        );
      }
    }
  }

  const platform = raw.platform || "";
  const coverUrl = raw.coverUrl || "";
  let cover = "";
  if (opts.saveCover && coverUrl) {
    cover = await downloadCover(coverUrl, platformReferer(platform, normalized));
  }
  const kind = raw.kind;
  const platformTag = platform && platform !== "generic" ? ` · ${labelOfPlatform(platform)}` : "";
  const sourceLabel =
    kind === "direct"
      ? `外链直链${platformTag}`
      : kind === "hls"
      ? `外链 HLS${platformTag}`
      : `${kind === "embed" ? "平台内嵌" : "平台解析"} · ${labelOfPlatform(platform || "generic")}`;
  return {
    url: normalized,
    kind,
    platform: platform || (kind === "direct" || kind === "hls" ? "" : "generic"),
    sourceLabel,
    title: raw.title || "",
    durationSec: raw.durationSec && raw.durationSec > 0 ? Math.round(raw.durationSec) : null,
    coverUrl,
    cover,
    embedUrl: raw.embedUrl || "",
    streamUrl: raw.streamUrl || "",
    note: raw.note || "",
    linkNext: raw.linkNext || "",
  };
}

export async function resolveExternalVideo(
  input: string,
  opts: ResolveOptions = { saveCover: true }
): Promise<ResolvedExternalVideo> {
  return resolveCore(input, opts);
}

// ---------- 播放期解析（带短缓存，兼容平台地址时效） ----------

const playCache = new Map<string, { at: number; stream: string }>();
const PLAY_CACHE_TTL_MS = 2 * 60 * 1000;
const PLAY_CACHE_MAX = 120;

export async function resolvePlaybackStream(url: string, force = false): Promise<string> {
  const now = Date.now();
  const hit = playCache.get(url);
  if (!force && hit && now - hit.at < PLAY_CACHE_TTL_MS) return hit.stream;
  let stream = "";
  try {
    const resolved = await resolveCore(url, { saveCover: false, probeDuration: false });
    if (
      resolved.streamUrl &&
      (resolved.kind === "direct" || resolved.kind === "hls" || resolved.kind === "page")
    ) {
      stream = resolved.streamUrl;
    }
  } catch {
    stream = "";
  }
  if (stream) {
    if (playCache.size >= PLAY_CACHE_MAX) playCache.clear();
    playCache.set(url, { at: now, stream });
  }
  return stream;
}

// ---------- 签名代理与 HLS 改写 ----------

export function signedStreamUrl(target: string, referer = ""): string {
  const u = Buffer.from(target, "utf8").toString("base64url");
  const r = referer ? Buffer.from(referer, "utf8").toString("base64url") : "";
  const sig = mediaSignature(`${target}\n${referer}`);
  return `/api/video/stream?u=${u}${r ? `&r=${r}` : ""}&s=${sig}`;
}

export function verifyStreamParams(
  u: string,
  r: string,
  s: string
): { url: string; referer: string } | null {
  try {
    if (!u || !s) return null;
    const target = Buffer.from(u, "base64url").toString("utf8");
    if (!/^https?:\/\//i.test(target) || target.length > 4096) return null;
    const referer = r ? Buffer.from(r, "base64url").toString("utf8") : "";
    if (referer && !/^https?:\/\//i.test(referer)) return null;
    if (!verifyMediaSignature(`${target}\n${referer}`, s)) return null;
    return { url: target, referer };
  } catch {
    return null;
  }
}

function guessContentType(url: string, ct: string): string {
  if (ct && ct !== "application/octet-stream") return ct;
  const ext = (url.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
  const map: Record<string, string> = {
    mp4: "video/mp4",
    m4v: "video/x-m4v",
    webm: "video/webm",
    mov: "video/quicktime",
    ogv: "video/ogg",
    ogg: "video/ogg",
    ts: "video/mp2t",
    m3u8: "application/vnd.apple.mpegurl",
  };
  return map[ext] || "application/octet-stream";
}

/**
 * HLS master playlist 定档：只保留分辨率/带宽最高的一路变体，避免
 * hls.js 的 capLevelToPlayerSize、ExoPlayer/AVPlayer 初始 ABR 先选 270p 再缓慢爬升，
 * 导致儿童内容前几秒明显发糊。设置 BABY_HLS_KEEP_ALL_VARIANTS=1 可恢复保留全部档位。
 */
function selectBestHlsVariant(text: string): string {
  if (process.env.BABY_HLS_KEEP_ALL_VARIANTS === "1") return text;
  const lines = text.split(/\r?\n/);
  const blocks: { start: number; end: number; score: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith("#EXT-X-STREAM-INF:")) continue;
    let j = i + 1;
    while (j < lines.length && (!lines[j].trim() || lines[j].trim().startsWith("#"))) j++;
    if (j >= lines.length) break;
    const attrs = t.slice("#EXT-X-STREAM-INF:".length);
    const bandwidth = Number(attrs.match(/BANDWIDTH\s*=\s*(\d+)/i)?.[1] || 0);
    const res = attrs.match(/RESOLUTION\s*=\s*(\d+)\s*x\s*(\d+)/i);
    const score = Number(res?.[1] || 0) * Number(res?.[2] || 0) * 100000 + bandwidth;
    blocks.push({ start: i, end: j, score });
    i = j;
  }
  if (blocks.length <= 1) return text;
  const best = blocks.reduce((a, b) => (b.score > a.score ? b : a));
  const drop = new Set<number>();
  for (const b of blocks) {
    if (b === best) continue;
    for (let k = b.start; k <= b.end; k++) drop.add(k);
  }
  return lines.filter((_, i) => !drop.has(i)).join("\n");
}

function rewritePlaylist(text: string, playlistUrl: string, referer: string): string {
  return selectBestHlsVariant(text)
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith("#")) {
        // #EXT-X-KEY / #EXT-X-MAP / #EXT-X-MEDIA 等标签里的 URI 同步改写
        return line.replace(/URI="([^"]+)"/g, (_m, uri: string) => {
          const abs = absUrl(uri, playlistUrl);
          if (!abs) return `URI="${uri}"`;
          return `URI="${signedStreamUrl(abs, referer)}"`;
        });
      }
      const abs = absUrl(t, playlistUrl);
      if (!abs) return line;
      return signedStreamUrl(abs, referer);
    })
    .join("\n");
}

// 央视 CDN 备用线路：部分云主机出口 IP 会被主 CDN（腾讯云）拒绝 403，
// 自动切换到网宿/其他 CDN 线路；路径尾部（含 GUID）与查询参数保持一致。
const CCTV_CDN_HOSTS = new Set([
  "newcntv.qcloudcdn.com",
  "hls.cntv.lxdns.com",
  "dhls.cntv.lxdns.com",
  "dhlsbd.v.cntv.cn",
  "dhls.cntv.qcloudcdn.com",
  "dhls.cntv.kcdnvip.com",
  "dh5ws01.v.cntv.cn",
  "dh5wswx02.v.cntv.cn",
  "dhls2.cntv.cdn20.com",
]);
// 只保留实测可正常解码的 /asp/hls/ 兼容线路；网宿 h5e/enc/enc2 等高清线路
// 存在码流损坏导致三端花屏，不再作为自动备用线路
const CCTV_ALT_PREFIXES = [
  "https://hls.cntv.lxdns.com/asp/hls/",
  "https://newcntv.qcloudcdn.com/asp/hls/",
];

export function cctvAlternateStreams(target: string): string[] {
  let u: URL;
  try {
    u = new URL(target);
  } catch {
    return [];
  }
  const custom = process.env.BABY_CCTV_ALTERNATE_BASES?.trim();
  if (!custom && !CCTV_CDN_HOSTS.has(u.hostname.toLowerCase())) return [];
  // 兼容旧路径 /asp/hls/<tail> 与新路径 /asp/(h5e|enc|enc2|hlsaudio)/hls/<tail>
  const m = u.pathname.match(/\/asp\/(?:(?:h5e|enc|enc2|hlsaudio)\/hls|hls)\/(.+)$/i);
  if (!m || !/[0-9a-f]{32}/i.test(m[1])) return [];
  const tail = m[1];
  const prefixes = custom
    ? custom
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, "") + "/")
        .filter((s) => s !== "/")
    : CCTV_ALT_PREFIXES;
  return prefixes.map((p) => `${p}${tail}${u.search}`).filter((v) => v !== target);
}

/**
 * 代理远端视频源：转发 Range、补齐 Referer/UA、HLS 播放列表改写为签名分片地址
 * - 上游 403/401/400 多为防盗链校验：按「记录过的有效 Referer → 传入 Referer → 空 Referer → 上游自身 Origin」重试，
 *   并记住每个 (主机, 传入 Referer) 组合实际可用的策略，后续分片请求直接命中，避免反复试错拖慢起播
 * - 央视上游 403 / 网络失败时自动尝试备用 CDN 线路
 */
const refererMemory = new Map<string, string>();

function rememberReferer(host: string, primary: string, used: string): void {
  if (refererMemory.size > 500 && !refererMemory.has(`${host}\n${primary}`)) refererMemory.clear();
  refererMemory.set(`${host}\n${primary}`, used);
}

function upstreamReferers(host: string, primary: string, origin: string): string[] {
  const list: string[] = [];
  const add = (r: string) => {
    if (!list.includes(r)) list.push(r);
  };
  const remembered = refererMemory.get(`${host}\n${primary}`);
  if (remembered !== undefined) add(remembered);
  add(primary);
  add("");
  add(`${origin}/`);
  return list;
}

interface Http1Upstream {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: ReadableStream<Uint8Array>;
}

/**
 * 用 HTTP/1.1 拉取媒体流并转成容错 Web ReadableStream。
 *
 * 背景：Node 内置 fetch 在 HTTP/2 下会严格校验 content-length，
 * 部分 CDN（尤其带 Range 或边缘转码时）声明的长度与实际 body 字节数不符，
 * 触发 UND_ERR_RES_CONTENT_LENGTH_MISMATCH / http2ErrorCode=2，
 * 使 fetch body 被 terminate，Next.js 将其 pipe 给客户端时抛出 "failed to pipe response"。
 * 媒体数据面改走 HTTP/1.1，并对上游异常断开做优雅收尾（交给播放器 Range 续传），
 * 避免整条播放请求变成 502/503。
 */
function streamViaHttp1(
  target: string,
  req: Request,
  headers: Record<string, string>,
  redirectsLeft = 5
): Promise<Http1Upstream> {
  return new Promise((resolve, reject) => {
    let url: URL;
    try {
      url = new URL(target);
    } catch {
      reject(new Error("Bad target"));
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      reject(new Error("Bad protocol"));
      return;
    }
    if (isUnsafeUpstreamHost(url.hostname)) {
      reject(new Error("Blocked target"));
      return;
    }
    const mod = url.protocol === "https:" ? https : http;
    const upstream = mod.request(
      url,
      { method: "GET", headers, signal: req.signal },
      (res) => {
        const status = res.statusCode || 502;
        if (status >= 300 && status < 400 && res.headers.location && redirectsLeft > 0) {
          res.resume();
          let next: string;
          try {
            next = new URL(res.headers.location, url).toString();
          } catch {
            reject(new Error("Bad redirect"));
            return;
          }
          const nextHeaders = { ...headers };
          try {
            if (new URL(next).origin !== url.origin) delete nextHeaders.Referer;
          } catch {
            // ignore
          }
          streamViaHttp1(next, req, nextHeaders, redirectsLeft - 1).then(resolve, reject);
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Upstream error ${status}`));
          return;
        }
        const source = Readable.toWeb(res) as ReadableStream<Uint8Array>;
        const reader = source.getReader();
        let closed = false;
        const body = new ReadableStream<Uint8Array>({
          async pull(controller) {
            if (closed) {
              controller.close();
              return;
            }
            try {
              const { done, value } = await reader.read();
              if (done) {
                closed = true;
                controller.close();
                return;
              }
              if (value) controller.enqueue(value);
            } catch {
              // 上游 content-length 不符或连接提前重置：优雅结束本次响应，
              // 不把异常抛给 Next.js 的响应管道，播放器可自行按 Range 续传
              closed = true;
              controller.close();
            }
          },
          async cancel(reason) {
            closed = true;
            await reader.cancel(reason).catch(() => {});
            res.destroy();
          },
        });
        resolve({ status, headers: res.headers, body });
      }
    );
    upstream.on("error", reject);
    upstream.end();
  });
}

export async function proxyRemote(
  target: string,
  req: Request,
  referer = ""
): Promise<Response> {
  let targetUrl: URL;
  try {
    targetUrl = new URL(target);
  } catch {
    return new Response("Bad target", { status: 400 });
  }
  if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
    return new Response("Bad target", { status: 400 });
  }
  if (isUnsafeUpstreamHost(targetUrl.hostname)) {
    return new Response("Blocked target", { status: 403 });
  }

  const candidates = [target, ...cctvAlternateStreams(target)].filter(
    (c) => {
      try {
        return !isUnsafeUpstreamHost(new URL(c).hostname);
      } catch {
        return false;
      }
    }
  );
  let lastError = "Upstream fetch failed";
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    let curl: URL;
    try {
      curl = new URL(candidate);
    } catch {
      continue;
    }
    const referers = upstreamReferers(curl.hostname, referer, curl.origin);
    let upstream: Response | null = null;
    let usedReferer = referer;
    let lastStatus = 0;
    let networkError = false;
    for (const ref of referers) {
      const headers = baseHeaders({
        ...(ref ? { Referer: ref } : {}),
        Accept: "*/*",
        "Accept-Encoding": "identity",
      });
      const range = req.headers.get("range");
      if (range) headers.Range = range;

      try {
        upstream = await fetch(candidate, {
          method: "GET",
          redirect: "follow",
          headers,
          signal: req.signal,
        });
      } catch {
        upstream = null;
        networkError = true;
        lastError = "Upstream fetch failed";
        break;
      }
      if (upstream.ok || upstream.status === 206) {
        usedReferer = ref;
        rememberReferer(curl.hostname, referer, ref);
        break;
      }
      lastStatus = upstream.status;
      await upstream.body?.cancel().catch(() => {});
      upstream = null;
      lastError = `Upstream error ${lastStatus}`;
      // 仅防盗链相关状态码值得换 Referer 重试
      if (lastStatus !== 403 && lastStatus !== 401 && lastStatus !== 400) break;
    }

    if (!upstream) {
      // 仅对 403 / 5xx / 网络错误切换备用线路，其余状态直接返回
      const retryable = networkError || lastStatus === 403 || lastStatus >= 500;
      if (i === candidates.length - 1 || !retryable) {
        return new Response(lastError, { status: 502 });
      }
      continue;
    }

    const ct = (upstream.headers.get("content-type") || "").toLowerCase();
    const finalUrl = upstream.url || candidate;
    const looksPlaylist =
      ct.includes("mpegurl") ||
      HLS_EXT.test(finalUrl) ||
      (/octet-stream/.test(ct) && HLS_EXT.test(candidate));

    if (looksPlaylist) {
      const buf = await readLimited(upstream, MAX_PLAYLIST_BYTES);
      const text = buf.toString("utf8");
      if (text.trimStart().startsWith("#EXTM3U")) {
        // 分片地址沿用本次实际可用的 Referer，避免代理与直连 Referer 策略不一致
        const rewritten = rewritePlaylist(text, finalUrl, usedReferer);
        return new Response(rewritten, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": "*",
          },
        });
      }
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": guessContentType(finalUrl, ct),
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    // 媒体数据面改走 HTTP/1.1，绕开 undici HTTP/2 对 content-length 的严格校验；
    // 先释放 fetch 侧 stream，避免残留连接与 length mismatch 异常继续冒泡
    await upstream.body?.cancel().catch(() => {});
    const range = req.headers.get("range");
    let h1: Http1Upstream;
    try {
      h1 = await streamViaHttp1(
        finalUrl,
        req,
        baseHeaders({
          ...(usedReferer ? { Referer: usedReferer } : {}),
          Accept: "*/*",
          "Accept-Encoding": "identity",
          ...(range ? { Range: range } : {}),
        })
      );
    } catch (e) {
      lastError = describeFetchError(e);
      if (i === candidates.length - 1) return new Response(lastError, { status: 502 });
      continue;
    }

    const outHeaders = new Headers();
    outHeaders.set("Content-Type", guessContentType(finalUrl, ct));
    // 不向下游透传上游 Content-Length：上游 HTTP/2 CDN 的长度声明可能与实际字节不符，
    // 透传会把长度错误传播给播放器；改为 chunked 传输，由 Content-Range 保留 Range 语义
    const cr = h1.headers["content-range"];
    if (typeof cr === "string") outHeaders.set("Content-Range", cr);
    outHeaders.set("Accept-Ranges", h1.headers["accept-ranges"] || "bytes");
    outHeaders.set("Cache-Control", "private, max-age=0, no-store");
    outHeaders.set("Access-Control-Allow-Origin", "*");
    outHeaders.set("X-Content-Type-Options", "nosniff");
    return new Response(h1.body, { status: h1.status, headers: outHeaders });
  }
  return new Response(lastError, { status: 502 });
}
