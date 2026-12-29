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
}

export const BULK_IMPORT_MAX_RAW = 2 * 1024 * 1024;
export const BULK_IMPORT_MAX_ITEMS = 300;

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

/** 把粘贴文本中的转义字符与长文本包裹还原成可读 HTML */
export function unwrapBulkText(raw: string): string {
  let text = String(raw || "");
  // 常见长文本包裹：<long_text_quote>...</long_text_quote> 内才是真实 HTML
  const qStart = text.indexOf("<long_text_quote>");
  const qEnd = text.lastIndexOf("</long_text_quote>");
  if (qStart >= 0 && qEnd > qStart) {
    text = text.slice(qStart + "<long_text_quote>".length, qEnd);
  }
  text = text
    .replace(/^@long-text:\s*"?/i, "")
    .replace(/\\u002[fF]/g, "/")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003[dD]/gi, "=")
    .replace(/\\u003[cC]/gi, "<")
    .replace(/\\u003[eE]/gi, ">")
    .replace(/\\"/g, '"')
    .replace(/\\\//g, "/");
  return decodeEntities(text);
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

/** 纯文本行提取：支持「标题 URL」或逐行 URL（含播放器包装链接） */
function extractPlainItems(text: string, baseUrl = ""): ParsedImportItem[] {
  const items: ParsedImportItem[] = [];
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    const urlMatch = s.match(/(?:https?:)?\/\/[^\s<>"'，。；、）)]+/i);
    if (!urlMatch) continue;
    const url = urlMatch[0];
    const explicit = s.replace(url, " ").replace(/[\t|,-]+/g, " ").trim();
    const meta = queryMeta(normalizeBulkUrl(url, baseUrl));
    const titleText = explicit || meta.title || url.split("/").pop() || url;
    const item = makeItem(url, titleText, "", baseUrl);
    if (item) items.push(item);
  }
  return items;
}

/** 解析粘贴内容，按 URL 去重，保留最先出现的条目；baseUrl 用于补全相对链接 */
export function parseBulkImportText(raw: string, baseUrl = ""): ParsedImportItem[] {
  const text = unwrapBulkText(raw);
  if (!text.trim()) return [];
  const base = baseUrl.trim();
  const dd = extractDdItems(text, base);
  const candidates = dd.length > 0 ? dd : extractAnchorItems(text, base);
  const list = candidates.length > 0 ? candidates : extractPlainItems(text, base);
  const seen = new Set<string>();
  const result: ParsedImportItem[] = [];
  for (const item of list) {
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    result.push(item);
    if (result.length >= BULK_IMPORT_MAX_ITEMS) break;
  }
  return result;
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
    result.push({
      url,
      title: title || fullTitle || url.split("/").pop() || url,
      fullTitle: fullTitle || title,
      series,
      no,
      coverUrl,
      platform,
    });
    if (result.length >= BULK_IMPORT_MAX_ITEMS) break;
  }
  return result;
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
