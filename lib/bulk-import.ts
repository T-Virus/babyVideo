// ============================================================
// 批量导入解析器（前后端共用，纯函数，无 DOM / Node 依赖）
// 支持从长文本包裹（@long-text:"..." / <long_text_quote>）与 CCTV 等
// 站点列表 HTML 中批量提取视频链接、标题、集数、剧名与封面图。
// ============================================================

import type { Collection } from "./data";

export interface ParsedImportItem {
  url: string; // 规范化后的 http(s) 链接
  title: string; // 分集标题（去掉《剧名》与「第 N 集」后的短标题）
  fullTitle: string; // 原始完整标题
  series: string; // 《剧名》
  no: number | null; // 第几集
  coverUrl: string; // 绝对封面图地址（可为空）
  platform: string; // 平台标识（cctv / bilibili / ...）
  /** 包装链接模板：粘贴内容同时包含播放器包装链接与剧集列表时，由服务端按每集真实源重建链接 */
  wrapTemplate?: string;
  /** 列表项对应的来源页面地址（用于解析该集真实 m3u8） */
  pageUrl?: string;
  /** 已知分集时长（秒），在线解析关闭时作为兜底 */
  durationSec?: number;
}

export const BULK_IMPORT_MAX_RAW = 2 * 1024 * 1024;
export const BULK_IMPORT_MAX_ITEMS = 300;

/** 批量导入方式：合集页自动展开 / 剧集列表 HTML / 逐行链接 */
export type BulkImportMode = "collection" | "html" | "lines";

export interface BulkParseOptions {
  /** 单独填写的播放器包装链接模板（HTML 模式与列表内容分开输入） */
  template?: string;
  /** 强制按逐行链接解析：不识别 HTML 标签，不套用内嵌模板（模板需通过 options.template 传入） */
  linesOnly?: boolean;
}

const CN_DIGITS: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4,
  五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

function decodeEntities(input: string): string {
  return input
    .replace(/&quot;/gi, '"')
    .replace(/&(?:apos|#0?39);/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return "";
      }
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      try {
        return String.fromCodePoint(Number(dec));
      } catch {
        return "";
      }
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");
}

function stripTags(input: string): string {
  return decodeEntities(input.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function decodeBulkText(text: string): string {
  return decodeEntities(
    String(text || "")
      .replace(/^@long-text:\s*"?/i, "")
      .replace(/\\u002[fF]/g, "/")
      .replace(/\\u0026/gi, "&")
      .replace(/\\u003[dD]/gi, "=")
      .replace(/\\u003[cC]/gi, "<")
      .replace(/\\u003[eE]/gi, ">")
      .replace(/\\"/g, '"')
      .replace(/\\\//g, "/")
  );
}

/** 把粘贴文本中的转义字符与长文本包裹还原成可读 HTML */
export function unwrapBulkText(raw: string): string {
  let text = String(raw || "");
  // 常见长文本包裹：<long_text_quote>...</long_text_quote> 内才是真实 HTML
  const qStart = text.indexOf("<long_text_quote>");
  const qEnd = text.lastIndexOf("</long_text_quote>");
  if (qStart >= 0 && qEnd > qStart) {
    text = text.slice(qStart + "<long_text_quote>".length, qEnd);
  }
  return decodeBulkText(text);
}

// ---------- 播放器包装链接模板拼接 ----------
// 采集站播放器的真实 iframe 地址形如：
//   https://p.dqplayer.top:8899/player/analysis.php?v=<m3u8>&next=<来源页>&tittle=<标题>
// 用户常把「缺少 next 路径的模板」与「剧集列表 HTML（/vodplay/63381-1-12.html）」一起粘贴，
// 这里把列表里每一条相对链接拼到模板的 next 参数上。

const WRAP_MEDIA_KEYS = new Set([
  "v", "url", "src", "u", "play", "playurl", "video", "videourl",
  "m3u8", "file", "source", "target", "link", "stream",
]);
const WRAP_NEXT_KEYS = new Set(["next", "ref", "referer", "referrer"]);
const MEDIA_LIKE_RE = /\.(?:m3u8|mp4|m4v|webm|mov|mkv|flv|ts)(?:[?#]|$)/i;
const TEMPLATE_URL_RE = /(?:https?:)?\/\/[A-Za-z0-9\-._~:/?#@!$&*+,;=%]+/gi;

function isMediaLikeUrl(value: string): boolean {
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    return MEDIA_LIKE_RE.test(new URL(value).pathname);
  } catch {
    return MEDIA_LIKE_RE.test(value);
  }
}

function parseWrapperTemplate(raw: string): {
  nextKey: string;
  next: string;
  mediaKey: string;
  media: string;
} | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    let mediaKey = "";
    let media = "";
    let nextKey = "";
    let next = "";
    for (const [k, v] of u.searchParams) {
      const key = k.toLowerCase();
      if (!mediaKey && WRAP_MEDIA_KEYS.has(key) && isMediaLikeUrl(v.trim())) {
        mediaKey = k;
        media = v.trim();
      }
      if (!nextKey && WRAP_NEXT_KEYS.has(key)) {
        nextKey = k;
        next = v.trim();
      }
    }
    // 必须是「视频源在查询参数里」的播放器包装链接；普通直链/页面链接不算
    if (!mediaKey || !media) return null;
    const playerLike = /(?:^|\/)(?:player|analysis|parse|play)(?:\/|\.php|$)/i.test(u.pathname);
    if (!playerLike && !nextKey) return null;
    return { mediaKey, media, nextKey, next };
  } catch {
    return null;
  }
}

/**
 * 包装链接的 v 参数若在多条不同分集间完全相同，说明复制到的链接是「当前播放集」的模板值
 * （只有 next 分集页面不同）。此时标记为按 next 页面逐集回源解析真实视频源并重建链接，
 * 否则整批分集都会指向同一集视频。
 */
function markRepeatedWrapperMedia(items: ParsedImportItem[]): ParsedImportItem[] {
  const parsed = items.map((it) =>
    it.pageUrl ? null : parseWrapperTemplate(it.url)
  );
  const groups = new Map<string, number[]>();
  parsed.forEach((info, i) => {
    if (!info || !info.media) return;
    if (!/^https?:\/\//i.test(info.next)) return;
    const list = groups.get(info.media);
    if (list) list.push(i);
    else groups.set(info.media, [i]);
  });
  const marked = new Set<number>();
  for (const idxs of groups.values()) {
    if (idxs.length < 2) continue;
    const pages = new Set(
      idxs.map((i) => normalizeBulkUrl(parsed[i]!.next)).filter(Boolean)
    );
    if (pages.size < 2) continue; // 指向同一个页面：确实是同一段视频，不干预
    for (const i of idxs) marked.add(i);
  }
  if (marked.size === 0) return items;
  return items.map((it, i) => {
    if (!marked.has(i)) return it;
    const pageUrl = normalizeBulkUrl(parsed[i]!.next);
    if (!pageUrl) return it;
    return { ...it, wrapTemplate: it.url, pageUrl };
  });
}

/** 从粘贴内容中找出播放器包装链接模板（分析页 + 查询参数内的视频源） */
export function findWrapperTemplate(raw: string): string {
  const text = decodeBulkText(raw);
  for (const m of text.matchAll(TEMPLATE_URL_RE)) {
    const candidate = normalizeBulkUrl(m[0]);
    if (candidate && parseWrapperTemplate(candidate)) return candidate;
  }
  return "";
}

/** 包装模板 next 参数指向的来源站 Origin（用于补全列表里的相对链接） */
export function wrapperTemplateBase(template: string): string {
  const info = template ? parseWrapperTemplate(normalizeBulkUrl(template)) : null;
  if (!info) return "";
  if (/^https?:\/\//i.test(info.next)) {
    try {
      return `${new URL(info.next).origin}/`;
    } catch {
      // ignore
    }
  }
  try {
    return `${new URL(normalizeBulkUrl(template)).origin}/`;
  } catch {
    return "";
  }
}

function querySafeValue(value: string): string {
  // 值里带 & / # / 空白会破坏查询串结构时才编码；普通 URL（含 : /）保持站点原始写法
  return /[&#\s]/.test(value) ? encodeURIComponent(value) : value;
}

/**
 * 在包装链接模板上替换参数：
 * - media：换成该集真实 m3u8/mp4
 * - next：换成来源页地址（或下一集页面）
 * - title：仅当模板已有 tittle/title 参数时替换
 * media / next 未传（undefined）则保持模板原值；传空字符串表示显式清空。
 */
export function spliceWrapperUrl(
  template: string,
  patch: { media?: string; next?: string; title?: string } = {}
): string {
  const tpl = normalizeBulkUrl(template);
  if (!tpl) return "";
  const qIndex = tpl.indexOf("?");
  if (qIndex < 0) return tpl;
  const hashIndex = tpl.indexOf("#", qIndex);
  const head = tpl.slice(0, qIndex);
  const query = tpl.slice(qIndex + 1, hashIndex >= 0 ? hashIndex : tpl.length);
  const parts = query.split("&").filter(Boolean);
  let mediaDone = patch.media === undefined;
  let nextDone = patch.next === undefined;
  let titleDone = patch.title === undefined;
  const out = parts.map((part) => {
    const eq = part.indexOf("=");
    const rawKey = eq >= 0 ? part.slice(0, eq) : part;
    let key = rawKey;
    try {
      key = decodeURIComponent(rawKey);
    } catch {
      // ignore
    }
    const lower = key.toLowerCase();
    if (!mediaDone && WRAP_MEDIA_KEYS.has(lower)) {
      mediaDone = true;
      return `${rawKey}=${querySafeValue(patch.media || "")}`;
    }
    if (!nextDone && WRAP_NEXT_KEYS.has(lower)) {
      nextDone = true;
      return `${rawKey}=${querySafeValue(patch.next || "")}`;
    }
    if (!titleDone && (lower === "tittle" || lower === "title")) {
      titleDone = true;
      return `${rawKey}=${encodeURIComponent(patch.title || "")}`;
    }
    return part;
  });
  if (!mediaDone && patch.media) out.push(`v=${querySafeValue(patch.media)}`);
  if (!nextDone && patch.next) out.push(`next=${querySafeValue(patch.next)}`);
  return `${head}?${out.join("&")}`;
}

/** 默认的第三方播放器包装地址（采集站 iframe 使用的 dqplayer 解析页） */
export const DEFAULT_WRAPPER_PLAYER_URL =
  "https://p.dqplayer.top:8899/player/analysis.php";

/** 由单集真实视频源拼出播放器包装链接（v=<m3u8>&next=<下一集页面>&tittle=<标题>） */
export function buildWrapperLink(opts: {
  media: string;
  next?: string;
  title?: string;
  player?: string;
}): string {
  const player = normalizeBulkUrl(opts.player || DEFAULT_WRAPPER_PLAYER_URL);
  const media = normalizeBulkUrl(opts.media);
  if (!player || !media) return "";
  const parts = [`v=${querySafeValue(media)}`];
  const next = normalizeBulkUrl(opts.next || "");
  if (next) parts.push(`next=${querySafeValue(next)}`);
  if (opts.title && opts.title.trim()) {
    parts.push(`tittle=${encodeURIComponent(opts.title.trim())}`);
  }
  return `${player}?${parts.join("&")}`;
}

/** 是否已是播放器包装链接（视频源在查询参数里） */
export function isWrapperLinkUrl(raw: string): boolean {
  return Boolean(parseWrapperTemplate(normalizeBulkUrl(raw)));
}

/** 是否为 B 站系域名（含 b23.tv 短链与 bilibili.tv） */
export function isBilibiliHost(raw: string): boolean {
  const url = normalizeBulkUrl(raw);
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host === "b23.tv" ||
      host === "bilibili.com" ||
      host.endsWith(".bilibili.com") ||
      host === "bilibili.tv" ||
      host.endsWith(".bilibili.tv")
    );
  } catch {
    return false;
  }
}

/** 是否为 B 站视频页（BV / av 号，含分P链接与短链需重定向后识别） */
export function isBilibiliVideoUrl(raw: string): boolean {
  const url = normalizeBulkUrl(raw);
  if (!url || !isBilibiliHost(url)) return false;
  try {
    const u = new URL(url);
    return (
      /\/video\/(?:BV[0-9A-Za-z]{8,}|av\d+)/i.test(u.pathname) ||
      /(?:[?&])(?:bvid=BV[0-9A-Za-z]{8,}|aid=\d+)/i.test(u.search)
    );
  } catch {
    return false;
  }
}

export function isCctvHost(host: string): boolean {
  const h = String(host || "").toLowerCase();
  return (
    h === "cctv.com" ||
    h.endsWith(".cctv.com") ||
    h === "cctv.cn" ||
    h.endsWith(".cctv.cn") ||
    h === "cntv.cn" ||
    h.endsWith(".cntv.cn") ||
    h === "cntv.com" ||
    h.endsWith(".cntv.com")
  );
}

/** 央视单集页 / 专辑页：可通过专辑接口检索同一合集下全部高清分集 */
export function isCctvCollectionPageUrl(raw: string): boolean {
  const url = normalizeBulkUrl(raw);
  if (!url) return false;
  try {
    const u = new URL(url);
    if (!isCctvHost(u.hostname)) return false;
    return /\/(?:VIDE|VIDAA)[A-Za-z0-9]{10,}\.shtml$/i.test(u.pathname);
  } catch {
    return false;
  }
}

/**
 * 哪类单条链接可作为「合集/播放页」自动展开成全部分集：
 * http(s) 网页链接、不是包装链接、不是已知平台单页、不是媒体直链或静态资源；
 * B 站 BV/av 视频页按分P列表展开（已定位到具体分P ?p=N 的链接不再二次展开）；
 * 央视单集/专辑页按专辑分集清单展开全部分集。
 */
export function isExpandablePageUrl(raw: string): boolean {
  const url = normalizeBulkUrl(raw);
  if (!url) return false;
  if (parseWrapperTemplate(url)) return false;
  if (isBilibiliVideoUrl(url)) {
    try {
      return !/[?&]p=\d+/.test(new URL(url).search);
    } catch {
      return false;
    }
  }
  if (isCctvCollectionPageUrl(url)) return true;
  if (platformOfUrl(url)) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (MEDIA_LIKE_RE.test(u.pathname)) return false;
  return !/\.(?:js|css|png|jpg|jpeg|gif|webp|svg|zip|rar|7z|pdf|json|xml|txt)(?:[?#]|$)/i.test(
    u.pathname
  );
}

/**
 * 仅解析出一条例目、且该条目本身就是可展开的合集/播放页链接（未套包装模板）时，
 * 返回该链接用于自动抓取整页剧集列表展开全部分集。
 * 用于「剧集列表 HTML / 逐行链接」方式下用户直接粘贴一条合集页链接的场景。
 */
export function expandablePageFromItems(items: ParsedImportItem[]): string {
  if (items.length !== 1) return "";
  const only = items[0];
  if (only.wrapTemplate || only.pageUrl) return "";
  return isExpandablePageUrl(only.url) ? only.url : "";
}

export interface CollectionEpisodeLink {
  url: string; // 分集播放页绝对地址
  title: string; // 列表中的分集标题（如「第01集」）
  no: number | null;
}

/** 播放页路径的集数前缀：/vodplay/179837-1-2.html → https://站/vodplay/179837-1- */
function playPathPrefix(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    // 仅识别「/<id>-<sid>-<nid>.html」形态的播放页，避免把普通路径误当前缀
    if (!/-\d+\.html?$/i.test(u.pathname)) return "";
    return `${u.origin}${u.pathname.replace(/\d+\.html?$/i, "")}`;
  } catch {
    return "";
  }
}

/** 剧集列表容器（macCMS 播放页/采集站列表）：<ul class="anthology-list-play ..."> */
function playlistContainers(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(
    /<ul\b[^>]*class\s*=\s*["'][^"']*(?:anthology|playlist|play-list)[^"']*["'][^>]*>([\s\S]*?)<\/ul>/gi
  )) {
    out.push(m[1]);
  }
  return out;
}

function metaContent(html: string, key: string): string {
  const target = key.toLowerCase();
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const k = (attr(tag, "property") || attr(tag, "name")).toLowerCase();
    if (k === target) return attr(tag, "content");
  }
  return "";
}

interface HtmlPageMeta {
  title: string;
  series: string;
  coverUrl: string;
  baseUrl: string;
}

/** 从整页 HTML 提取标题/剧名/封面，并尽量推断站点地址（canonical / og:url / 站内绝对链接） */
function htmlPageMeta(html: string): HtmlPageMeta {
  const rawTitle =
    metaContent(html, "og:title") ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ||
    "";
  const title = stripTags(rawTitle);
  const series = title ? parseBulkTitle(title).series : "";
  let baseUrl = "";
  const canonicalTag =
    html.match(/<link\b[^>]*rel\s*=\s*["'][^"']*canonical[^"']*["'][^>]*>/i)?.[0] || "";
  const pageRef =
    normalizeBulkUrl(canonicalTag ? attr(canonicalTag, "href") : "") ||
    normalizeBulkUrl(metaContent(html, "og:url"));
  if (pageRef) {
    try {
      baseUrl = `${new URL(pageRef).origin}/`;
    } catch {
      baseUrl = "";
    }
  }
  if (!baseUrl) {
    for (const m of html.matchAll(
      /<a\b[^>]*href\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*>/gi
    )) {
      const u = normalizeBulkUrl(m[1]);
      if (!u) continue;
      try {
        const pu = new URL(u);
        if (pu.pathname.length <= 1) continue;
        if (
          /\.(?:js|css|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|mp4|m3u8)(?:[?#]|$)/i.test(
            pu.pathname
          )
        ) {
          continue;
        }
        baseUrl = `${pu.origin}/`;
        break;
      } catch {
        // ignore
      }
    }
  }
  if (!baseUrl) {
    // 页面其他位置（如分享链接 <span>）出现的站内绝对页面地址
    for (const m of html.matchAll(/https?:\/\/[A-Za-z0-9\-._~:/?#@!$&*+,;=%]+/g)) {
      const u = normalizeBulkUrl(m[0]);
      if (!u) continue;
      try {
        const pu = new URL(u);
        if (pu.pathname.length <= 1) continue;
        if (
          /\.(?:js|css|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|mp4|m3u8)(?:[?#]|$)/i.test(
            pu.pathname
          )
        ) {
          continue;
        }
        baseUrl = `${pu.origin}/`;
        break;
      } catch {
        // ignore
      }
    }
  }
  return {
    title,
    series,
    coverUrl: normalizeBulkUrl(metaContent(html, "og:image"), baseUrl),
    baseUrl,
  };
}

/**
 * 从剧集列表 HTML 提取单条播放线路的分集条目（macCMS 播放页通常有 CJK/E 线两组列表，
 * 只取第一组，避免两倍重复）；忽略页面上的导航、推荐等其他链接，并按集数升序排列。
 */
function extractPlaylistItems(html: string, baseUrl: string): ParsedImportItem[] {
  const meta = htmlPageMeta(html);
  const out: ParsedImportItem[] = [];
  const seen = new Set<string>();
  for (const src of playlistContainers(html)) {
    const anchors = [...src.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
    if (anchors.length === 0) continue;
    for (const m of anchors) {
      const href = attr(m[1], "href");
      if (!href) continue;
      const url = normalizeBulkUrl(href, baseUrl);
      if (!url || seen.has(url)) continue;
      const item = makeItem(href, tagText(m[2]), meta.coverUrl, baseUrl);
      if (!item) continue;
      seen.add(url);
      out.push({
        ...item,
        series: item.series || meta.series,
        coverUrl: item.coverUrl || meta.coverUrl,
      });
    }
    break;
  }
  out.sort((x, y) => {
    if (x.no != null && y.no != null) return x.no - y.no;
    if (x.no != null) return -1;
    if (y.no != null) return 1;
    return 0;
  });
  return out;
}

/**
 * 从合集播放页 HTML 中提取该页下所有分集页面链接：
 * 优先取 macCMS 播放列表容器 `<ul class="anthology-list-play...">` 内的链接；
 * 找不到容器时回退为整页中与入口页同前缀（/vodplay/179837-1-N.html）的链接。
 * 入口页是播放页时只保留同一线路（同 id-sid 前缀），避免把另一播放线路的分集也并进来；
 * 结果与入口页同源、按集数升序去重。
 */
export function extractCollectionEpisodes(
  html: string,
  pageUrl: string
): CollectionEpisodeLink[] {
  const base = normalizeBulkUrl(pageUrl);
  if (!base || !html) return [];
  let baseOrigin = "";
  try {
    baseOrigin = new URL(base).origin;
  } catch {
    return [];
  }
  const prefix = playPathPrefix(base);
  const anchors: Array<{ href: string; text: string }> = [];
  // 多线路页面会有多个剧集列表：优先取与入口页同线路（同 /<id>-<sid>- 前缀）的那一组，
  // 找不到匹配时再取第一组，避免打开第二条线路（如 63381-2-1.html）时误取第一条线路的列表。
  const containers = playlistContainers(html);
  let listHtml = "";
  if (prefix) {
    for (const src of containers) {
      const matched = [...src.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].some((m) => {
        const abs = normalizeBulkUrl(attr(m[1], "href"), base);
        return Boolean(abs && abs.startsWith(prefix) && /-\d+\.html?(?:[?#]|$)/i.test(abs));
      });
      if (matched) {
        listHtml = src;
        break;
      }
    }
  }
  if (!listHtml) listHtml = containers[0] || "";
  const collect = (src: string) => {
    for (const m of src.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const href = attr(m[1], "href");
      if (!href) continue;
      anchors.push({ href, text: tagText(m[2]) });
    }
  };
  if (listHtml) collect(listHtml);
  if (anchors.length === 0 && prefix) {
    for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const href = attr(m[1], "href");
      if (!href) continue;
      const abs = normalizeBulkUrl(href, base);
      if (!abs) continue;
      if (abs.startsWith(prefix) && /-\d+\.html?(?:[?#]|$)/i.test(abs)) {
        anchors.push({ href, text: tagText(m[2]) });
      }
    }
  }
  const seen = new Set<string>();
  const out: CollectionEpisodeLink[] = [];
  anchors.forEach((a) => {
    const url = normalizeBulkUrl(a.href, base);
    if (!url || seen.has(url)) return;
    if (prefix && !url.startsWith(prefix)) return;
    try {
      if (new URL(url).origin !== baseOrigin) return;
      if (MEDIA_LIKE_RE.test(new URL(url).pathname)) return;
    } catch {
      return;
    }
    seen.add(url);
    const parsed = parseBulkTitle(a.text);
    out.push({ url, title: a.text || "", no: parsed.no ?? null });
  });
  out.sort((x, y) => {
    if (x.no != null && y.no != null) return x.no - y.no;
    if (x.no != null) return -1;
    if (y.no != null) return 1;
    return 0;
  });
  return out.slice(0, BULK_IMPORT_MAX_ITEMS);
}

function applyWrapperTemplate(
  items: ParsedImportItem[],
  template: string,
  base: string
): ParsedImportItem[] {
  let siteOrigin = "";
  try {
    siteOrigin = new URL(base).origin;
  } catch {
    siteOrigin = "";
  }
  return items.map((item) => {
    // 列表项本身已经是完整的播放器包装链接（含 v=与 next=），不能再往模板里套一层
    if (parseWrapperTemplate(item.url)) return item;
    let pageOrigin = "";
    try {
      pageOrigin = new URL(item.url).origin;
    } catch {
      pageOrigin = "";
    }
    // 只拼接与模板来源站同源的列表条目，避免误伤其它站点的列表
    if (siteOrigin && pageOrigin !== siteOrigin) return item;
    const url = spliceWrapperUrl(template, { next: item.url });
    if (!url || url === item.url) return item;
    return { ...item, url, pageUrl: item.url, wrapTemplate: template };
  });
}

/** 规范化 http(s) 地址，支持 // 协议相对写法、HTML 实体与按站点地址补全相对链接 */
export function normalizeBulkUrl(raw: string, baseUrl = ""): string {
  let s = decodeEntities(String(raw || "")).trim();
  s = s.replace(/^&quot;|&quot;$/g, "").replace(/^["']|["']$/g, "");
  if (!s) return "";
  if (s.startsWith("//")) s = `https:${s}`;
  if (!/^https?:\/\//i.test(s)) {
    // 相对链接（如采集站列表里的 /vodplay/63381-1-2.html）：需要站点地址才能补全
    if (!baseUrl) return "";
    try {
      const base = new URL(baseUrl);
      if (base.protocol !== "http:" && base.protocol !== "https:") return "";
      const abs = new URL(s, base);
      if (abs.protocol !== "http:" && abs.protocol !== "https:") return "";
      s = abs.toString();
    } catch {
      return "";
    }
  }
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch {
    return "";
  }
}

/** 仅凭 URL 判断平台，用于未做在线视频解析时的兜底标注 */
export function platformOfUrl(raw: string): string {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    const is = (d: string) => host === d || host.endsWith(`.${d}`);
    if (is("cctv.cn") || is("cntv.cn") || is("cctv.com") || is("cntv.com")) return "cctv";
    if (is("bilibili.com") || is("bilibili.tv") || host === "b23.tv") return "bilibili";
    if (is("youtube.com") || is("youtube-nocookie.com") || host === "youtu.be") return "youtube";
    if (is("v.qq.com")) return "tencent";
    if (is("youku.com")) return "youku";
    if (is("tudou.com")) return "tudou";
    if (is("douyin.com")) return "douyin";
    if (is("iqiyi.com")) return "iqiyi";
    if (is("ixigua.com")) return "xigua";
  } catch {
    // ignore
  }
  return "";
}

/**
 * 播放器包装链接（如 dqplayer 的 `analysis.php?v=<m3u8>&next=...&tittle=动漫《微观小世界》第01集在线观看`）
 * 的标题参数里带有剧名与集数，作为纯链接行的标题来源。
 */
function queryMeta(url: string): { title: string; no: number | null } {
  try {
    const u = new URL(url);
    const raw = (u.searchParams.get("tittle") || u.searchParams.get("title") || "").trim();
    if (!raw) return { title: "", no: null };
    const cleaned = stripTags(raw)
      .replace(/^(?:动漫|动画|电影|电视剧|连续剧|综艺|纪录片|记录片)\s*/, "")
      .replace(/\s*(?:高清)?(?:在线观看|在线播放|免费观看|完整版)\s*$/, "")
      .trim();
    const title = cleaned || stripTags(raw);
    return { title, no: parseBulkTitle(title).no };
  } catch {
    return { title: "", no: null };
  }
}

function parseCnNumber(s: string): number | null {
  if (/^\d+$/.test(s)) return Number(s);
  if (!s || !/^[零〇一二两三四五六七八九十百]+$/.test(s)) return null;
  let total = 0;
  let section = 0;
  let digit = 0;
  for (const ch of s) {
    if (ch === "百") {
      section += (digit || 1) * 100;
      digit = 0;
    } else if (ch === "十") {
      section += (digit || 1) * 10;
      digit = 0;
    } else {
      digit = CN_DIGITS[ch] ?? 0;
    }
  }
  const n = section + digit;
  return n > 0 ? n : null;
}

/** 从「《布鲁伊1》 第41集 爸爸和妈妈」中拆解剧名、集数、分集标题 */
export function parseBulkTitle(rawTitle: string): {
  title: string;
  fullTitle: string;
  series: string;
  no: number | null;
} {
  const full = stripTags(rawTitle).trim();
  const series = full.match(/《([^》]+)》/)?.[1]?.trim() || "";
  const epMatch = full.match(/第\s*([0-9零〇一二两三四五六七八九十百]+)\s*集/);
  const no = epMatch ? parseCnNumber(epMatch[1]) : null;
  let title = full
    .replace(/《[^》]+》\s*/, "")
    .replace(/第\s*[0-9零〇一二两三四五六七八九十百]+\s*集\s*/, "")
    .replace(/^[\s\-_:：·.|/]+/, "")
    .trim();
  if (!title) title = full;
  return { title, fullTitle: full, series, no };
}

function attr(tag: string, name: string): string {
  const m = tag.match(
    new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")
  );
  return decodeEntities(m?.[1] ?? m?.[2] ?? m?.[3] ?? "").trim();
}

function tagText(html: string): string {
  return stripTags(html.replace(/<br\s*\/?>/gi, " "));
}

function makeItem(
  url: string,
  titleText: string,
  coverText: string,
  baseUrl = ""
): ParsedImportItem | null {
  const cleanUrl = normalizeBulkUrl(url, baseUrl);
  if (!cleanUrl) return null;
  const parsed = parseBulkTitle(titleText);
  const meta = queryMeta(cleanUrl);
  const metaParsed = meta.title ? parseBulkTitle(meta.title) : null;
  if (!parsed.fullTitle && !metaParsed) return null;
  const series = parsed.series || metaParsed?.series || "";
  const no = parsed.no ?? metaParsed?.no ?? null;
  const fullTitle = parsed.fullTitle || metaParsed?.fullTitle || titleText;
  let title = parsed.fullTitle ? parsed.title : metaParsed?.title || fullTitle;
  // 标题里只有《剧名》与第N集（没有分集名）时用「第N集」作短标题，避免整季几十集同名
  if (series && no != null && title === fullTitle) {
    title = `第${String(no).padStart(2, "0")}集`;
  }
  return {
    url: cleanUrl,
    title,
    fullTitle,
    series,
    no,
    coverUrl: normalizeBulkUrl(coverText, baseUrl),
    platform: platformOfUrl(cleanUrl),
  };
}

/** 按 <dd> 卡片提取（央视网 list_box / dl 列表的标准结构） */
function extractDdItems(html: string, baseUrl = ""): ParsedImportItem[] {
  const items: ParsedImportItem[] = [];
  for (const m of html.matchAll(/<dd\b[^>]*>([\s\S]*?)<\/dd>/gi)) {
    const block = m[1];
    const anchors = [...block.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
    const first = anchors.find((a) => attr(a[1], "href"));
    if (!first) continue;
    const href = attr(first[1], "href");
    const titleAttr = attr(first[1], "title");
    const textBlock = block.match(/<div\b[^>]*class\s*=\s*["'][^"']*\btext\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
    const titleText = titleAttr || tagText(textBlock || "") || tagText(first[2]);
    const img = block.match(/<img\b([^>]*)>/i)?.[1] || "";
    const item = makeItem(
      href,
      titleText,
      attr(img, "src") || attr(img, "data-src"),
      baseUrl
    );
    if (item) items.push(item);
  }
  return items;
}

/** 通用 <a> 标签提取，兼容非 <dd> 结构的列表页片段 */
function extractAnchorItems(html: string, baseUrl = ""): ParsedImportItem[] {
  const items: ParsedImportItem[] = [];
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attr(m[1], "href");
    if (!href) continue;
    const titleText = attr(m[1], "title") || tagText(m[2]);
    const near = html.slice(Math.max(0, m.index - 600), m.index + 800);
    const img = near.match(/<img\b([^>]*)>/i)?.[1] || "";
    const item = makeItem(
      href,
      titleText,
      attr(img, "src") || attr(img, "data-src"),
      baseUrl
    );
    if (item) items.push(item);
  }
  return items;
}

/** 从多行文本中提取每行第一条 http(s) 链接（用于合集页链接模式，去重、保持顺序） */
export function extractUrlLines(raw: string, max = 10): string[] {
  const text = unwrapBulkText(raw);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    const m = s.match(/(?:https?:)?\/\/[^\s<>"'，。；、）)]+/i);
    if (!m) continue;
    const url = normalizeBulkUrl(m[0]);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= max) break;
  }
  return out;
}

/** 纯文本行提取：支持「标题 URL」或逐行 URL（含播放器包装链接与相对链接） */
function extractPlainItems(text: string, baseUrl = ""): ParsedImportItem[] {
  const items: ParsedImportItem[] = [];
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    const urlMatch = s.match(/(?:https?:)?\/\/[^\s<>"'，。；、）)]+/i);
    let url = urlMatch ? urlMatch[0] : "";
    if (!url && baseUrl) {
      // 逐行链接模式支持 /vodplay/... 这类相对链接（需配合站点地址）
      const rel = s.match(/(?:^|[\s\t|])(\/[^\s<>"'，。；、）)]+)/);
      if (rel) url = rel[1];
    }
    if (!url) continue;
    const explicit = s.replace(url, " ").replace(/[\t|,-]+/g, " ").trim();
    const meta = queryMeta(normalizeBulkUrl(url, baseUrl));
    const titleText = explicit || meta.title || url.split("/").pop() || url;
    const item = makeItem(url, titleText, "", baseUrl);
    if (item) items.push(item);
  }
  return items;
}

/** 解析粘贴内容，按 URL 去重，保留最先出现的条目；baseUrl 用于补全相对链接 */
export function parseBulkImportText(
  raw: string,
  baseUrl = "",
  options: BulkParseOptions = {}
): ParsedImportItem[] {
  const inlineTemplate = findWrapperTemplate(raw);
  const explicitRaw = (options.template || "").trim();
  const explicitTemplate = explicitRaw
    ? normalizeBulkUrl(explicitRaw) || findWrapperTemplate(explicitRaw)
    : "";
  const validExplicit =
    explicitTemplate && parseWrapperTemplate(explicitTemplate) ? explicitTemplate : "";
  const template = validExplicit || (options.linesOnly ? "" : inlineTemplate);
  const text = unwrapBulkText(raw);
  if (!text.trim()) return [];
  // 站点地址优先级：手动填写 → 包装模板 next 推导 → 整页 HTML 的 canonical/og:url/站内链接
  const htmlMeta = htmlPageMeta(text);
  const base =
    baseUrl.trim() ||
    (template ? wrapperTemplateBase(template) : "") ||
    htmlMeta.baseUrl;
  let list: ParsedImportItem[];
  if (options.linesOnly) {
    list = extractPlainItems(text, base);
    if (validExplicit && list.length > 0) {
      list = applyWrapperTemplate(list, validExplicit, base);
    }
  } else {
    // 剧集列表容器（anthology-list-play 等）优先：只取当前线路的分集，忽略页面导航/推荐链接
    const hasPlaylist = playlistContainers(text).length > 0;
    const playlist = hasPlaylist ? extractPlaylistItems(text, base) : [];
    const dd = hasPlaylist ? [] : extractDdItems(text, base);
    const candidates =
      playlist.length > 0
        ? playlist
        : dd.length > 0
        ? dd
        : hasPlaylist
        ? []
        : extractAnchorItems(text, base);
    list =
      candidates.length > 0
        ? candidates
        : hasPlaylist
        ? []
        : extractPlainItems(text, base);
    // 同时含包装模板与列表：为每条列表链接拼出逐集包装地址
    if (template && (candidates.length > 0 || validExplicit)) {
      list = applyWrapperTemplate(list, template, base);
    }
    // 列表本身没有剧名时，从页面 <title> 或模板 tittle 补全剧名/封面
    const tplMeta = template ? queryMeta(template) : { title: "", no: null };
    const fallbackSeries =
      htmlMeta.series || (tplMeta.title ? parseBulkTitle(tplMeta.title).series : "");
    if (fallbackSeries || htmlMeta.coverUrl) {
      list = list.map((it) => ({
        ...it,
        series: it.series || fallbackSeries,
        coverUrl: it.coverUrl || htmlMeta.coverUrl,
      }));
    }
  }
  const seen = new Set<string>();
  const result: ParsedImportItem[] = [];
  for (const item of list) {
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    result.push(item);
    if (result.length >= BULK_IMPORT_MAX_ITEMS) break;
  }
  return markRepeatedWrapperMedia(result);
}

/** 校验并规范化前端回填的条目（支持用户在预览中修改集数/标题） */
export function normalizeBulkItems(
  input: unknown
): ParsedImportItem[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: ParsedImportItem[] = [];
  for (const row of input) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const url = normalizeBulkUrl(typeof r.url === "string" ? r.url : "");
    if (!url || seen.has(url)) continue;
    const title = typeof r.title === "string" ? r.title.trim().slice(0, 120) : "";
    const fullTitle = typeof r.fullTitle === "string" ? r.fullTitle.trim().slice(0, 120) : title;
    const series = typeof r.series === "string" ? r.series.trim().slice(0, 80) : "";
    const rawNo = Number(r.no);
    const no = Number.isInteger(rawNo) && rawNo > 0 ? rawNo : null;
    const coverUrl = normalizeBulkUrl(typeof r.coverUrl === "string" ? r.coverUrl : "");
    const platform =
      typeof r.platform === "string" && /^[a-z0-9_-]+$/i.test(r.platform)
        ? r.platform
        : platformOfUrl(url);
    seen.add(url);
    const wrapTemplate =
      typeof r.wrapTemplate === "string" ? normalizeBulkUrl(r.wrapTemplate) : "";
    const pageUrl = typeof r.pageUrl === "string" ? normalizeBulkUrl(r.pageUrl) : "";
    const rawDuration = Number(r.durationSec);
    const durationSec =
      Number.isFinite(rawDuration) && rawDuration > 0 && rawDuration < 24 * 3600
        ? Math.round(rawDuration)
        : undefined;
    result.push({
      url,
      title: title || fullTitle || url.split("/").pop() || url,
      fullTitle: fullTitle || title,
      series,
      no,
      coverUrl,
      platform,
      ...(durationSec ? { durationSec } : {}),
      ...(wrapTemplate && pageUrl ? { wrapTemplate, pageUrl } : {}),
    });
    if (result.length >= BULK_IMPORT_MAX_ITEMS) break;
  }
  return markRepeatedWrapperMedia(result);
}

export interface BulkImportDetail {
  url: string;
  title: string;
  status: "created" | "skipped" | "failed";
  reason?: string;
  episodeId?: string;
}

export interface BulkImportResult {
  created: number;
  skipped: number;
  failed: number;
  details: BulkImportDetail[];
}

export type BulkImportJobStatus = "queued" | "running" | "done" | "error";

/** 后台批量导入任务快照（POST 返回 jobId 后由前端轮询查询） */
export interface BulkImportJobSnapshot {
  id: string;
  status: BulkImportJobStatus;
  total: number;
  processed: number;
  created: number;
  skipped: number;
  failed: number;
  details: BulkImportDetail[];
  collection: Collection | null;
  error?: string;
}

/** 从条目中推断合集名称（《剧名》优先） */
export function inferCollectionTitle(items: ParsedImportItem[]): string {
  for (const item of items) {
    if (item.series) return item.series;
  }
  return "";
}

/**
 * 按列表顺序为缺少集数的条目分配自增序号。
 * - 已有明确集数的条目保留原值，并让后续自增从其之后继续；
 * - 导入已有合集时传入 existingMaxNo，避免与已有分集序号冲突；
 * - 同一批次内不会分配重复序号。
 */
export function assignBulkImportNumbers<T extends { no: number | null }>(
  items: T[],
  existingMaxNo = 0
): Array<T & { no: number }> {
  let cursor = Number.isFinite(existingMaxNo) ? Math.max(0, Math.floor(existingMaxNo)) : 0;
  const used = new Set<number>();
  return items.map((item) => {
    const explicit =
      Number.isInteger(item.no) && (item.no as number) > 0
        ? (item.no as number)
        : null;
    if (explicit !== null) {
      cursor = Math.max(cursor, explicit);
      used.add(explicit);
      return { ...item, no: explicit };
    }
    let next = cursor + 1;
    while (used.has(next)) next += 1;
    cursor = next;
    used.add(next);
    return { ...item, no: next };
  });
}

/**
 * 合集页展开失败时的统一错误提示（/api/import/expand 与 /api/import/bulk 共用）：
 * 当失败原因是服务器到采集站的网络不可达（如出口 IP 被目标站拦截、连接超时）时，
 * 额外给出「在可访问该站的电脑上采集 → 复制全部链接 → 逐行链接导入」的替代流程。
 */
export function formatExpandFailure(reason?: string): string {
  const detail = (reason || "").trim();
  const base = `未能从该页面识别出合集分集列表${
    detail ? `：${detail}` : ""
  }（仅支持带剧集列表的采集站播放页与 B 站多P视频页）`;
  if (!detail) return base;
  const networkBlocked =
    /请求超时|ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|UND_ERR|Connect Timeout|ETIMEOUT|网络|fetch failed|socket/i.test(
      detail
    );
  if (!networkBlocked) return base;
  return `${base}。服务器无法访问该采集站（可能出口 IP 被目标站拦截）；可在能访问该站的电脑上用「合集页链接」采集分集，点预览区「复制已选链接」，再粘贴到本服务的「逐行链接」方式导入`;
}
