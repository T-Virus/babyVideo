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
  type ParsedImportItem,
} from "@/lib/bulk-import";
import {
  extractMacPageTitle,
  fetchHtmlDocument,
  parseMacPlayerPage,
  type MacPlayerPageInfo,
} from "@/lib/server/video-source";

const EXPAND_CONCURRENCY = 6;

export interface ExpandedCollectionPage {
  expanded: boolean;
  collectionTitle: string;
  coverUrl: string;
  items: ParsedImportItem[];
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
  if (!pageUrl || !isExpandablePageUrl(pageUrl)) return empty;

  const doc = await fetchHtmlDocument(pageUrl);
  if (!doc) return empty;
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
    if (!own) return empty;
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
