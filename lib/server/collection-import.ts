// ============================================================
// 合集/多P视频页展开：
// - 采集站合集页（如 https://www.iysdq2.com/vodplay/179837-1-1.html）：
//   1) 抓取入口页 HTML，提取剧集列表里所有分集页面链接；
//   2) 逐集访问分集页，读取 macCMS player_aaaa 里的真实视频源、
//      下一集链接与页面标题；
//   3) 拼成逐集包装链接（analysis.php?v=<m3u8>&next=<下一页>&tittle=...）
//      作为待导入条目返回（解析预览 / 批量导入共用）。
// - B 站视频页（如 https://www.bilibili.com/video/BV1gJkHYZEbp/）：
//   读取视频信息接口的分P列表，展开为逐集 ?p=N 链接，播放时按分P解析真实视频源。
// - 央视网单集/专辑页（如 https://tv.cctv.com/2026/03/27/VIDE...shtml）：
//   经 getVideoAlbumInfoByVideoId 找到所属专辑，再解析专辑页 jsonData 分集数组，
//   展开为全部分集链接；每集播放时由服务端解析腾讯云稳定高清线路。
// ============================================================

import {
  BULK_IMPORT_MAX_ITEMS,
  buildWrapperLink,
  extractCollectionEpisodes,
  isBilibiliHost,
  isBilibiliVideoUrl,
  isCctvCollectionPageUrl,
  isCctvHost,
  isExpandablePageUrl,
  normalizeBulkUrl,
  parseBulkTitle,
  platformOfUrl,
  spliceWrapperUrl,
  type ParsedImportItem,
} from "@/lib/bulk-import";
import {
  cctvApiJson,
  extractMacPageTitle,
  fetchBilibiliView,
  fetchHtmlDocument,
  fetchHtmlDocumentDetail,
  followLinkRedirects,
  parseMacPlayerPage,
  type BilibiliView,
  type MacPlayerPageInfo,
} from "@/lib/server/video-source";

const EXPAND_CONCURRENCY = 6;

export interface ExpandedCollectionPage {
  expanded: boolean;
  collectionTitle: string;
  coverUrl: string;
  items: ParsedImportItem[];
  /** 未能展开时的原因（用于后台错误提示与排查） */
  reason?: string;
}

export interface ExpandedCollectionPages extends ExpandedCollectionPage {
  /** 成功展开的页面数 */
  pages: number;
  /** 传入的页面数 */
  total: number;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

function padNo(no: number): string {
  return `第${String(no).padStart(2, "0")}集`;
}

// ---------- B 站多P视频展开 ----------

function httpsCover(raw: string): string {
  const s = String(raw || "").trim();
  return /^http:\/\/[^/]*hdslb\.com\//i.test(s) ? s.replace(/^http:\/\//i, "https://") : s;
}

/** 从 B 站视频标题提取剧名：优先取【】或《》中的短名 */
function bilibiliSeriesOf(title: string): string {
  const t = String(title || "").trim();
  const bracket = t.match(/^【([^】]{1,40})】/);
  if (bracket) return bracket[1].trim();
  const book = t.match(/《([^》]{1,40})》/);
  if (book) return book[1].trim();
  return t.replace(/[_|]+.*$/, "").trim().slice(0, 60);
}

/** 解析 B 站分P标题（如「小老虎丹尼尔 第002 丹尼尔的野餐_高清 720P」） */
function parseBilibiliPart(
  part: string,
  pageNo: number,
  series: string
): { title: string; fullTitle: string; no: number } {
  let text = String(part || "")
    .replace(/[_\s\-|]+(?:高清|超清|蓝光|720P|1080P|480P|360P|4K|mp4|flv).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (series && text.startsWith(series)) text = text.slice(series.length).trim();
  text = text.replace(/^[\s\-_:：·.|/]+/, "").trim();
  const ep = text.match(/第\s*(\d+)(?:\s*集)?\s*(.*)$/);
  let no = pageNo;
  let name = text;
  if (ep) {
    const parsed = Number(ep[1]);
    if (Number.isInteger(parsed) && parsed > 0) no = parsed;
    name = ep[2] || "";
  }
  name = name.replace(/^[\s\-_:：·.|/]+/, "").trim();
  const title = name || padNo(no);
  const fullTitle = series ? `《${series}》${padNo(no)} ${title}` : `${padNo(no)} ${title}`;
  return { title, fullTitle, no };
}

function bilibiliIdFromUrl(url: string): { bvid: string; avid: string } {
  const bvid = url.match(/BV[0-9A-Za-z]{8,}/)?.[0] || "";
  const avid =
    url.match(/\/video\/av(\d+)/i)?.[1] || url.match(/[?&]aid=(\d+)/)?.[1] || "";
  return { bvid, avid };
}

/** 展开 B 站视频页的全部分P为待导入条目 */
async function expandBilibiliVideo(inputUrl: string): Promise<ExpandedCollectionPage> {
  const empty: ExpandedCollectionPage = {
    expanded: false,
    collectionTitle: "",
    coverUrl: "",
    items: [],
  };
  let url = normalizeBulkUrl(inputUrl);
  if (!url) return { ...empty, reason: "链接不合法" };
  let { bvid, avid } = bilibiliIdFromUrl(url);
  if (!bvid && !avid) {
    // b23.tv 短链等高跳转地址：跟随重定向后再提取 BV / av 号
    const final = await followLinkRedirects(url);
    url = normalizeBulkUrl(final) || url;
    ({ bvid, avid } = bilibiliIdFromUrl(url));
  }
  if (!bvid && !avid) {
    return { ...empty, reason: "未能从 B 站链接中识别 BV / av 号" };
  }
  const view = await fetchBilibiliView({ bvid, aid: avid });
  if (!view) {
    return { ...empty, reason: "B 站视频信息接口未返回分P列表（可能视频已下架或接口受限）" };
  }
  const series = bilibiliSeriesOf(view.title);
  const collectionTitle = series || view.title.slice(0, 120);
  const coverUrl = httpsCover(view.pic);
  const finalBvid = view.bvid || bvid;
  const items: ParsedImportItem[] = view.pages.slice(0, BULK_IMPORT_MAX_ITEMS).map((p, idx) => {
    const epUrl = finalBvid
      ? `https://www.bilibili.com/video/${finalBvid}/?p=${p.page}`
      : `https://www.bilibili.com/video/av${view.aid}/?p=${p.page}`;
    const parsed = parseBilibiliPart(p.part, idx + 1, series);
    const durationSec =
      p.duration > 0 && p.duration < 24 * 3600 ? Math.round(p.duration) : undefined;
    return {
      url: epUrl,
      title: parsed.title,
      fullTitle: parsed.fullTitle,
      series,
      no: parsed.no,
      coverUrl: httpsCover(p.firstFrame) || coverUrl,
      platform: "bilibili",
      ...(durationSec ? { durationSec } : {}),
    };
  });
  return {
    expanded: items.length > 0,
    collectionTitle,
    coverUrl,
    items,
  };
}

// ---------- 央视网单集/专辑合集检索 ----------

const CCTV_WEB_API_BASE = process.env.BABY_CCTV_WEB_API_BASE || "https://api.cntv.cn";
const CCTV_PAGE_BASE = process.env.BABY_CCTV_PAGE_BASE || "https://tv.cctv.com";

function cctvTestablePage(raw: string): string {
  if (CCTV_PAGE_BASE === "https://tv.cctv.com") return raw;
  try {
    const u = new URL(raw);
    if (!isCctvHost(u.hostname)) return raw;
    return `${CCTV_PAGE_BASE}${u.pathname}${u.search}`;
  } catch {
    return raw;
  }
}

function cctvTestableApi(raw: string): string {
  if (CCTV_WEB_API_BASE === "https://api.cntv.cn") return raw;
  try {
    const u = new URL(raw);
    if (u.hostname !== "api.cntv.cn") return raw;
    return `${CCTV_WEB_API_BASE}${u.pathname}${u.search}`;
  } catch {
    return raw;
  }
}

/** 仅升级央视官方图床的 http 封面；离线 mock 地址保持原样 */
function cctvHttpsCover(raw: string): string {
  const s = String(raw || "").trim();
  if (s.startsWith("//")) return `https:${s}`;
  return /^http:\/\/[^/]*(?:cctvpic\.com|cntv\.cn|cctv\.com)\//i.test(s)
    ? s.replace(/^http:\/\//i, "https://")
    : s;
}

interface CctvEpisodeEntry {
  title: string;
  img: string;
  url: string;
}

/** 从央视专辑页的 var jsonData1 / jsonData2 数组中提取分集清单 */
function parseCctvJsonDataEpisodes(html: string): CctvEpisodeEntry[] {
  const out: CctvEpisodeEntry[] = [];
  const seen = new Set<string>();
  const blocks = html.match(/var\s+jsonData\d*\s*=\s*\[[\s\S]*?\]\s*;/g) || [];
  for (const block of blocks) {
    const objs = block.match(/\{[^{}]*['"]title['"][^{}]*\}/g) || [];
    for (const obj of objs) {
      const get = (key: string): string => {
        const m = obj.match(
          new RegExp(`['"]${key}['"]\\s*:\\s*['"]([^'"]*)['"]`)
        );
        return m ? m[1].trim() : "";
      };
      const title = get("title");
      const rawUrl = normalizeBulkUrl(get("url"));
      if (!title || !rawUrl) continue;
      let u: URL;
      try {
        u = new URL(rawUrl);
      } catch {
        continue;
      }
      if (!isCctvHost(u.hostname) || !/\/VIDE[A-Za-z0-9]{10,}\.shtml$/i.test(u.pathname)) {
        continue;
      }
      const canonical = `${u.origin}${u.pathname}`;
      if (seen.has(canonical)) continue;
      seen.add(canonical);
      out.push({ title, img: get("img"), url: canonical });
    }
  }
  return out;
}

function decodeCctvHtml(raw: string): string {
  return String(raw || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) =>
      String.fromCharCode(parseInt(h, 16))
    )
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)));
}

/**
 * 从央视专辑页静态分集列表（<dl id="fpy_indNN"> / <dd>）中提取分集。
 * 适配 edu.cctv.com 等未输出 jsonData 数组、直接服务端渲染分集卡片的模板；
 * 只读 fpy_ind 列表容器，避免把页面下方推荐位 / 排行榜里的其他视频混进来。
 */
function parseCctvHtmlEpisodes(html: string): CctvEpisodeEntry[] {
  const out: CctvEpisodeEntry[] = [];
  const seen = new Set<string>();
  const lists =
    html.match(/<dl[^>]*\bid=["']fpy_ind\d+["'][^>]*>[\s\S]*?<\/dl>/gi) || [];
  for (const list of lists) {
    const blocks = list.split(/<dd\b/i).slice(1);
    for (const block of blocks) {
      const chunk = block.split(/<\/dd>/i)[0] || block;
      const anchor = chunk.match(
        /<a\b[^>]*\bhref=["']([^"']*\/VID[A-Za-z0-9]{10,}\.shtml)[^"']*["'][^>]*>/i
      );
      if (!anchor) continue;
      let u: URL;
      try {
        u = new URL(decodeCctvHtml(anchor[1]), "https://tv.cctv.com/");
      } catch {
        continue;
      }
      if (!isCctvHost(u.hostname)) continue;
      const canonical = `${u.origin}${u.pathname}`;
      if (seen.has(canonical)) continue;
      const attrTitle =
        anchor[0].match(/\btitle=["']([^"']*)["']/i)?.[1] || "";
      const innerTitle =
        chunk.match(
          /class=["'][^"']*\btext\b[^"']*["'][\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i
        )?.[1] || "";
      const title = decodeCctvHtml(attrTitle || innerTitle.replace(/<[^>]+>/g, ""))
        .replace(/\s+/g, " ")
        .trim();
      if (!title) continue;
      const imgTag = chunk.match(/<img\b[^>]*>/i)?.[0] || "";
      const rawImg =
        imgTag.match(/\b(?:lazy|data-src|data-original)=["']([^"']+)["']/i)?.[1] ||
        imgTag.match(/\bsrc=["']([^"']+)["']/i)?.[1] ||
        "";
      const img = /(?:^|\/)img\.gif(?:[?#]|$)/i.test(rawImg)
        ? ""
        : decodeCctvHtml(rawImg);
      seen.add(canonical);
      out.push({ title, img, url: canonical });
    }
  }
  return out;
}

/** 央视专辑页分集清单：优先 jsonData 数组，其次静态分集列表 */
function parseCctvEpisodesFromHtml(html: string): CctvEpisodeEntry[] {
  const fromJson = parseCctvJsonDataEpisodes(html);
  if (fromJson.length > 0) return fromJson;
  return parseCctvHtmlEpisodes(html);
}

function parseCctvEpisodeTitle(
  raw: string,
  fallbackNo: number,
  seriesHint = ""
): { title: string; fullTitle: string; series: string; no: number } {
  const fullTitle = String(raw || "").replace(/\s+/g, " ").trim();
  const seriesFromTitle = fullTitle.match(/《([^》]{1,40})》/)?.[1]?.trim() || "";
  const hint = String(seriesHint || "").trim();
  // 标题未带书名号时（如「依娜和恰恰 第1集 拥抱新的一天」），用专辑名补出剧名
  const series =
    seriesFromTitle || (hint && fullTitle.startsWith(hint) ? hint : "");
  const m = fullTitle.match(/第\s*(\d+)\s*集/);
  const parsedNo = m ? Number(m[1]) : NaN;
  const no = Number.isInteger(parsedNo) && parsedNo > 0 ? parsedNo : fallbackNo;
  let rest = fullTitle.replace(/^《[^》]+》/, "");
  if (!seriesFromTitle && series) rest = rest.slice(series.length);
  const title =
    rest
      .replace(/第\s*\d+\s*集/, "")
      .replace(/^[\s\-_:：·.|/]+/, "")
      .trim() || padNo(no);
  return { title, fullTitle, series, no };
}

/** 从央视单集页或专辑页检索同一合集下全部高清分集 */
async function expandCctvVideo(inputUrl: string): Promise<ExpandedCollectionPage> {
  const empty: ExpandedCollectionPage = {
    expanded: false,
    collectionTitle: "",
    coverUrl: "",
    items: [],
  };
  const pageUrl = normalizeBulkUrl(inputUrl);
  if (!pageUrl || !isCctvCollectionPageUrl(pageUrl)) {
    return { ...empty, reason: "链接不是可识别的央视网视频页" };
  }
  let u: URL;
  try {
    u = new URL(pageUrl);
  } catch {
    return { ...empty, reason: "链接不合法" };
  }
  const itemId = u.pathname.match(/\/(VID[A-Z0-9]+)\.shtml$/i)?.[1] || "";
  if (!itemId) return { ...empty, reason: "未能识别央视视频 ID" };

  let albumUrl = `${u.origin}${u.pathname}`;
  let albumTitle = "";
  let coverUrl = "";
  const entry = await fetchHtmlDocumentDetail(cctvTestablePage(albumUrl));
  let entries = entry.doc?.html ? parseCctvEpisodesFromHtml(entry.doc.html) : [];
  let pageHtml = entry.doc?.html || "";

  if (entries.length === 0) {
    // 单集页：通过央视专辑接口反查所属专辑，再抓专辑页的全部分集清单
    const api = cctvTestableApi(
      `https://api.cntv.cn/NewVideoset/getVideoAlbumInfoByVideoId?id=${encodeURIComponent(
        itemId
      )}&serviceId=tvcctv`
    );
    const info = await cctvApiJson(api);
    const data = info?.data as Record<string, unknown> | undefined;
    const rawAlbum = typeof data?.url === "string" ? data.url.trim() : "";
    albumTitle = typeof data?.title === "string" ? data.title.trim() : "";
    coverUrl =
      typeof data?.image === "string" ? cctvHttpsCover(data.image) : "";
    if (!rawAlbum) {
      return { ...empty, reason: "该单集未关联合集，请改用逐行链接导入" };
    }
    try {
      const au = new URL(rawAlbum);
      if (!isCctvHost(au.hostname)) {
        return { ...empty, reason: "专辑地址不属于央视网" };
      }
      albumUrl = `${au.origin}${au.pathname}`;
    } catch {
      return { ...empty, reason: "专辑地址不合法" };
    }
    const album = await fetchHtmlDocumentDetail(cctvTestablePage(albumUrl));
    const html = album.doc?.html || "";
    if (!html) {
      return {
        ...empty,
        reason: `专辑页抓取失败${album.error ? `：${album.error}` : ""}`,
      };
    }
    entries = parseCctvEpisodesFromHtml(html);
    pageHtml = html;
  }
  if (entries.length === 0) {
    return { ...empty, reason: "央视专辑页未找到可用分集列表" };
  }

  // 标题不带《》也没有接口专辑名时，从首集标题的「剧名 第N集 ...」中反推剧名
  const derivedSeries =
    albumTitle ||
    String(entries[0]?.title || "")
      .match(/^(.+?)\s*第\s*\d+\s*集/)?.[1]
      ?.replace(/[《》]/g, "")
      .trim() ||
    "";
  const items: ParsedImportItem[] = entries
    .slice(0, BULK_IMPORT_MAX_ITEMS)
    .map((e, idx) => {
      const parsed = parseCctvEpisodeTitle(e.title, idx + 1, derivedSeries);
      return {
        url: e.url,
        title: parsed.title,
        fullTitle: parsed.fullTitle,
        series: parsed.series,
        no: parsed.no,
        coverUrl: cctvHttpsCover(e.img) || coverUrl,
        platform: "cctv",
      };
    });
  items.sort((a, b) => (a.no ?? 0) - (b.no ?? 0));
  const series = items.find((i) => i.series)?.series || "";
  const collectionTitle =
    series || derivedSeries || albumTitle || extractMacPageTitle(pageHtml) || "";
  return {
    expanded: true,
    collectionTitle,
    coverUrl: coverUrl || items.find((i) => i.coverUrl)?.coverUrl || "",
    items,
  };
}

/**
 * 逐行粘贴同一 B 站视频的 ?p=N 链接时，用一次视频信息接口补全每集的
 * 分集标题、原始集号、剧名、首帧封面与时长，避免出现「?p=1」这类裸标题。
 * 手工填写的非裸标题予以保留，仅补齐封面/时长等元数据。
 */
export async function enrichBilibiliPartItems(
  items: ParsedImportItem[]
): Promise<ParsedImportItem[]> {
  const groups = new Map<string, Array<{ idx: number; page: number }>>();
  items.forEach((item, idx) => {
    if (!isBilibiliVideoUrl(item.url)) return;
    const { bvid, avid } = bilibiliIdFromUrl(item.url);
    const key = bvid || avid;
    if (!key) return;
    const m = item.url.match(/[?&]p=(\d+)/);
    const page = m ? Number(m[1]) : 1;
    const refs = groups.get(key) || [];
    refs.push({ idx, page });
    groups.set(key, refs);
  });
  if (groups.size === 0) return items;

  const out = [...items];
  for (const [key, refs] of groups) {
    let view: BilibiliView | null = null;
    try {
      view = await fetchBilibiliView(
        key.startsWith("BV") ? { bvid: key } : { aid: key }
      );
    } catch {
      view = null;
    }
    if (!view || view.pages.length === 0) continue;
    const series = bilibiliSeriesOf(view.title);
    const coverUrl = httpsCover(view.pic);
    for (const { idx, page } of refs) {
      const p = view.pages.find((x) => x.page === page);
      if (!p) continue;
      const cur = out[idx];
      const parsed = parseBilibiliPart(p.part, page, series);
      const durationSec =
        p.duration > 0 && p.duration < 24 * 3600 ? Math.round(p.duration) : undefined;
      const bareTitle = /^\??p\s*=\s*\d+$/i.test(cur.title.trim()) || !cur.title.trim();
      out[idx] = {
        ...cur,
        title: bareTitle ? parsed.title : cur.title,
        fullTitle: bareTitle ? parsed.fullTitle : cur.fullTitle || parsed.fullTitle,
        series: cur.series || series,
        no: cur.no ?? parsed.no,
        coverUrl: httpsCover(p.firstFrame) || cur.coverUrl || coverUrl,
        platform: "bilibili",
        ...(durationSec ? { durationSec } : {}),
      };
    }
  }
  return out;
}

function buildEpisodeItem(opts: {
  epUrl: string;
  anchorTitle: string;
  anchorNo: number | null;
  info: MacPlayerPageInfo | null;
  series: string;
  coverUrl: string;
  fallbackNo: number;
}): ParsedImportItem {
  const { epUrl, anchorTitle, anchorNo, info, coverUrl } = opts;
  const no = info?.nid ?? anchorNo ?? opts.fallbackNo;
  const series = info?.vodName || parseBulkTitle(info?.title || anchorTitle).series || opts.series;
  let epTitle = anchorTitle.trim();
  // 列表文字不是「第N集」时（空/缺省）统一用第N集作短标题
  if (!epTitle || parseBulkTitle(epTitle).no == null) epTitle = padNo(no);
  const fullTitle = info?.title || (series ? `《${series}》${epTitle}` : epTitle);
  // 有真实视频源时拼成逐集包装链接（v=该集 m3u8、next=下一集页面、tittle=页面标题）
  const wrapper = info?.mediaUrl
    ? buildWrapperLink({
        media: info.mediaUrl,
        next: info.linkNext || epUrl,
        title: info.title || fullTitle,
      })
    : "";
  const url = wrapper || epUrl;
  return {
    url,
    title: epTitle,
    fullTitle,
    series,
    no,
    coverUrl: info?.coverUrl || coverUrl,
    platform: platformOfUrl(url),
  };
}

/**
 * 展开合集播放页：返回该页下全部分集的待导入条目。
 * 无法识别（非网页 / 站点不可访问 / 既无剧集列表又无 macCMS 播放数据）时返回 expanded:false。
 */
export async function expandCollectionPage(
  inputUrl: string
): Promise<ExpandedCollectionPage> {
  const empty: ExpandedCollectionPage = {
    expanded: false,
    collectionTitle: "",
    coverUrl: "",
    items: [],
  };
  const pageUrl = normalizeBulkUrl(inputUrl);
  if (!pageUrl) {
    return { ...empty, reason: "链接不是可识别的播放页地址" };
  }
  if (isBilibiliHost(pageUrl)) {
    return expandBilibiliVideo(pageUrl);
  }
  if (isCctvCollectionPageUrl(pageUrl)) {
    return expandCctvVideo(pageUrl);
  }
  if (!isExpandablePageUrl(pageUrl)) {
    return { ...empty, reason: "链接不是可识别的播放页地址" };
  }

  const fetched = await fetchHtmlDocumentDetail(pageUrl);
  const doc = fetched.doc;
  if (!doc) {
    return {
      ...empty,
      reason: `入口页抓取失败${fetched.error ? `：${fetched.error}` : ""}`,
    };
  }
  const finalUrl = normalizeBulkUrl(doc.url) || pageUrl;
  const own = parseMacPlayerPage(doc.html, finalUrl);
  const episodeLinks = extractCollectionEpisodes(doc.html, finalUrl);

  const entryTitle = own?.title || extractMacPageTitle(doc.html);
  const entrySeries = entryTitle ? parseBulkTitle(entryTitle).series : "";
  const collectionTitle =
    own?.vodName ||
    entrySeries ||
    entryTitle.replace(/第\s*[0-9零一二两三四五六七八九十百]+\s*集.*$/, "").trim() ||
    "";
  const pageCover = own?.coverUrl || "";

  // 非合集页：入口本身就是 macCMS 播放页时按单集处理
  if (episodeLinks.length === 0) {
    if (!own) {
      const pageTitle = extractMacPageTitle(doc.html);
      return {
        ...empty,
        reason: `入口页可访问（${doc.html.length} 字符${
          pageTitle ? `，标题：${pageTitle.slice(0, 40)}` : ""
        }），但页面中没有选集列表，也没有 macCMS 播放数据`,
      };
    }
    const item = buildEpisodeItem({
      epUrl: finalUrl,
      anchorTitle: own.nid ? padNo(own.nid) : "",
      anchorNo: own.nid,
      info: own,
      series: own.vodName || collectionTitle,
      coverUrl: pageCover,
      fallbackNo: 1,
    });
    return {
      expanded: true,
      collectionTitle: own.vodName || collectionTitle || item.series,
      coverUrl: item.coverUrl,
      items: [item],
    };
  }

  const targets = episodeLinks.slice(0, BULK_IMPORT_MAX_ITEMS);
  const resolvedList = await mapLimit(targets, EXPAND_CONCURRENCY, async (link) => {
    const epDoc = await fetchHtmlDocument(link.url);
    const info = epDoc
      ? parseMacPlayerPage(epDoc.html, normalizeBulkUrl(epDoc.url) || link.url)
      : null;
    return { link, info };
  });

  const series = own?.vodName || collectionTitle;
  const items = resolvedList.map(({ link, info }, idx) =>
    buildEpisodeItem({
      epUrl: link.url,
      anchorTitle: link.title,
      anchorNo: link.no,
      info,
      series,
      coverUrl: pageCover,
      fallbackNo: idx + 1,
    })
  );
  const cover =
    pageCover || items.find((it) => it.coverUrl)?.coverUrl || "";
  return {
    expanded: items.length > 0,
    collectionTitle: series,
    coverUrl: cover,
    items: items.map((it) => ({ ...it, coverUrl: it.coverUrl || cover })),
  };
}

/**
 * 展开一个或多个合集/播放页链接（合集页链接模式）：逐页展开后合并去重，
 * 合集标题与封面取第一个成功展开的页面。
 */
export async function expandCollectionPages(
  inputs: string[]
): Promise<ExpandedCollectionPages> {
  const urls: string[] = [];
  for (const raw of inputs) {
    const url = normalizeBulkUrl(raw);
    if (!url || urls.includes(url)) continue;
    urls.push(url);
    if (urls.length >= 10) break;
  }
  if (urls.length === 0) {
    return { expanded: false, collectionTitle: "", coverUrl: "", items: [], pages: 0, total: 0 };
  }
  const results = await mapLimit(urls, 3, async (url) => {
    try {
      return await expandCollectionPage(url);
    } catch (e) {
      return {
        expanded: false,
        collectionTitle: "",
        coverUrl: "",
        items: [],
        reason: `展开异常：${e instanceof Error ? e.message : String(e)}`,
      };
    }
  });
  const items: ParsedImportItem[] = [];
  const seen = new Set<string>();
  let collectionTitle = "";
  let coverUrl = "";
  let reason = "";
  let pages = 0;
  for (const res of results) {
    if (!res || !res.expanded || res.items.length === 0) {
      if (!reason && res?.reason) reason = res.reason;
      continue;
    }
    pages += 1;
    if (!collectionTitle && res.collectionTitle) collectionTitle = res.collectionTitle;
    if (!coverUrl && res.coverUrl) coverUrl = res.coverUrl;
    for (const item of res.items) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      items.push(item);
      if (items.length >= BULK_IMPORT_MAX_ITEMS) break;
    }
    if (items.length >= BULK_IMPORT_MAX_ITEMS) break;
  }
  return {
    expanded: items.length > 0,
    collectionTitle,
    coverUrl,
    items,
    pages,
    total: urls.length,
    ...(items.length > 0 ? {} : { reason }),
  };
}

/**
 * 逐集回源解析预览条目：列表 HTML / 逐行链接解析出的分集还是播放页地址，
 * 或已按模板拼过 next 但 v 仍是模板里的固定源时，并发抓取每集页面，
 * 用该集真实 m3u8、下一集页面与页面标题重建包装链接，使预览与最终导入一致。
 * 已是正常包装链接/直链、或页面不是 macCMS 播放页时保留原条目。
 */
export async function resolveEpisodeItems(
  input: ParsedImportItem[],
  template = ""
): Promise<{ items: ParsedImportItem[]; resolved: number; total: number }> {
  const list = input.slice(0, BULK_IMPORT_MAX_ITEMS);
  const tpl = normalizeBulkUrl(template);
  let resolved = 0;
  const items = await mapLimit(list, EXPAND_CONCURRENCY, async (item) => {
    const pageUrl =
      item.pageUrl ||
      (isExpandablePageUrl(item.url) && !isCctvCollectionPageUrl(item.url)
        ? item.url
        : "");
    if (!pageUrl) return item;
    const doc = await fetchHtmlDocument(pageUrl, 8000);
    const info = doc
      ? parseMacPlayerPage(doc.html, normalizeBulkUrl(doc.url) || pageUrl)
      : null;
    if (!info?.mediaUrl) return item;
    resolved += 1;
    const no = item.no ?? info.nid ?? null;
    const epTitle =
      item.title && parseBulkTitle(item.title).no != null
        ? item.title
        : no
        ? padNo(no)
        : item.title;
    const fullTitle = info.title || item.fullTitle || epTitle || item.title;
    const series =
      item.series || info.vodName || parseBulkTitle(info.title).series || "";
    const next = info.linkNext || pageUrl;
    const media = info.mediaUrl;
    const title = info.title || fullTitle;
    // 有模板时按模板重建（保留模板里的播放器地址与额外参数），否则生成标准 dqplayer 链接
    const wrapper = tpl
      ? spliceWrapperUrl(tpl, { media, next, title })
      : buildWrapperLink({ media, next, title });
    const url = wrapper || item.url;
    return {
      ...item,
      url,
      title: epTitle || item.title,
      fullTitle,
      series,
      no,
      coverUrl: item.coverUrl || info.coverUrl,
      platform: platformOfUrl(url),
    };
  });
  return { items, resolved, total: list.length };
}
