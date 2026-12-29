// ============================================================
// 采集站合集页展开：给一个合集/播放页链接（如 iysdq2 的
// https://www.iysdq2.com/vodplay/179837-1-1.html），
// 1) 抓取入口页 HTML，提取剧集列表里所有分集页面链接；
// 2) 逐集访问分集页，读取 macCMS player_aaaa 里的真实视频源、
//    下一集链接与页面标题；
// 3) 拼成逐集包装链接（analysis.php?v=<m3u8>&next=<下一页>&tittle=...）
//    作为待导入条目返回（解析预览 / 批量导入共用）。
// ============================================================

import {
  BULK_IMPORT_MAX_ITEMS,
  buildWrapperLink,
  extractCollectionEpisodes,
  isExpandablePageUrl,
  normalizeBulkUrl,
  parseBulkTitle,
  platformOfUrl,
  spliceWrapperUrl,
  type ParsedImportItem,
} from "@/lib/bulk-import";
import {
  extractMacPageTitle,
  fetchHtmlDocument,
  fetchHtmlDocumentDetail,
  parseMacPlayerPage,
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
  if (!pageUrl || !isExpandablePageUrl(pageUrl)) {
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
      item.pageUrl || (isExpandablePageUrl(item.url) ? item.url : "");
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
