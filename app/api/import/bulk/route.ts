import { requireAdmin } from "@/lib/server/auth";
import {
  fail,
  ok,
  parseCollectionInput,
  readJson,
} from "@/lib/server/api";
import {
  createCollection,
  getCollection,
  listEpisodes,
  updateEpisode,
} from "@/lib/server/db";
import {
  assignBulkImportNumbers,
  BULK_IMPORT_MAX_ITEMS,
  BULK_IMPORT_MAX_RAW,
  extractUrlLines,
  formatExpandFailure,
  inferCollectionTitle,
  isBilibiliHost,
  isCctvCollectionPageUrl,
  isExpandablePageUrl,
  normalizeBulkItems,
  parseBulkImportText,
  type BulkImportDetail,
  type ParsedImportItem,
} from "@/lib/bulk-import";
import {
  enrichBilibiliPartItems,
  expandCollectionPage,
  expandCollectionPages,
} from "@/lib/server/collection-import";
import {
  createBulkImportJob,
  getBulkImportJob,
  runBulkImport,
} from "@/lib/server/bulk-import-jobs";
import type { Collection, Episode } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 在线解析需要逐页访问外站，单次同步请求条目过多时会被反向代理判超时（504）；
// 超过该数量自动转后台任务，由前端轮询进度。
const AUTO_ASYNC_RESOLVE_LIMIT = 8;

/** 查询后台批量导入任务进度（需后台令牌） */
export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const jobId = new URL(req.url).searchParams.get("jobId")?.trim() || "";
  if (!jobId) return fail("缺少任务 ID");
  const job = getBulkImportJob(jobId);
  if (!job) {
    return fail("导入任务不存在或已过期，请刷新后台列表查看已录入的分集", 404);
  }
  return ok(job);
}

/** 批量导入：解析粘贴的 HTML 长文本 / 条目列表，一键写入合集与分集 */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");

  const raw = typeof body.raw === "string" ? body.raw : "";
  if (raw.length > BULK_IMPORT_MAX_RAW) {
    return fail(`粘贴内容过大（上限 ${Math.round(BULK_IMPORT_MAX_RAW / 1024 / 1024)}MB）`);
  }
  // 导入方式：collection=合集页链接自动展开；html=剧集列表 HTML；lines=逐行链接；
  // 未传时保持旧行为（自动识别内容，单条普通页面链接尝试展开合集）
  const mode =
    body.mode === "collection" || body.mode === "html" || body.mode === "lines"
      ? body.mode
      : "";
  const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : "";
  const template = typeof body.template === "string" ? body.template.trim() : "";
  let items: ParsedImportItem[] = [];
  if (Array.isArray(body.items)) {
    items = normalizeBulkItems(body.items);
  } else if (mode === "collection") {
    const urls = extractUrlLines(raw);
    if (urls.length === 0) return fail("请粘贴至少一条合集/播放页链接（http/https）");
    const expanded = await expandCollectionPages(urls);
    if (!expanded.expanded || expanded.items.length === 0) {
      return fail(formatExpandFailure(expanded.reason), 400);
    }
    items = expanded.items;
  } else {
    items = parseBulkImportText(raw, baseUrl, {
      template,
      linesOnly: mode === "lines",
    });
    // 旧行为兼容：未指定导入方式时，粘贴单条合集/播放页链接自动展开该页下全部分集
    if (
      !mode &&
      items.length === 1 &&
      (isExpandablePageUrl(items[0].url) ||
        isBilibiliHost(items[0].url) ||
        isCctvCollectionPageUrl(items[0].url))
    ) {
      try {
        const expanded = await expandCollectionPage(items[0].url);
        if (expanded.expanded && expanded.items.length > 0) items = expanded.items;
      } catch {
        // 展开失败时保持原单条解析
      }
    }
  }
  if (items.length === 0) return fail("未识别到有效视频链接，请检查粘贴内容");
  // 逐行粘贴多个 B 站分P链接时，按一次视频信息补全标题/集号/封面/时长
  items = await enrichBilibiliPartItems(items);
  if (items.length > BULK_IMPORT_MAX_ITEMS) {
    return fail(`单次最多导入 ${BULK_IMPORT_MAX_ITEMS} 条`);
  }

  const isNewCollection = !(typeof body.collectionId === "string" && body.collectionId.trim());
  let existingCollection: Collection | null = null;
  if (!isNewCollection) {
    existingCollection = getCollection((body.collectionId as string).trim());
    if (!existingCollection) return fail("目标合集不存在", 404);
  }

  const resolveVideos = body.resolveVideos !== false;
  const skipDuplicates = body.skipDuplicates !== false;
  const allEpisodes = listEpisodes();
  const existingUrls = new Set(
    allEpisodes
      .map((e) => e.videoUrl)
      .filter((u): u is string => Boolean(u))
  );
  // 缺少集数的条目按列表顺序自增；导入已有合集时接续该合集已有最大集数
  const targetMaxNo = existingCollection
    ? allEpisodes
        .filter((e) => e.collectionId === existingCollection!.id)
        .reduce((max, e) => Math.max(max, e.no), 0)
    : 0;
  const numberedItems = assignBulkImportNumbers(items, targetMaxNo);

  const toImport = numberedItems.filter((item) => {
    if (!skipDuplicates) return true;
    if (existingUrls.has(item.url)) return false;
    existingUrls.add(item.url);
    return true;
  });

  const skippedDetails: BulkImportDetail[] = [];
  if (skipDuplicates) {
    const importUrls = new Set(toImport.map((item) => item.url));
    for (const item of numberedItems) {
      if (!importUrls.has(item.url)) {
        skippedDetails.push({
          url: item.url,
          title: item.title,
          status: "skipped",
          reason: "已存在相同视频链接",
        });
      }
    }
    // 历史逐行导入可能留下标题为「?p=N」的 B 站裸条目：用补全后的元数据回写，
    // 这样重新粘贴原链接导入即可修复旧数据，无需先删除合集
    const byUrl = new Map(
      allEpisodes.filter((e) => e.videoUrl).map((e) => [e.videoUrl as string, e])
    );
    for (const item of numberedItems) {
      if (item.platform !== "bilibili") continue;
      const old = byUrl.get(item.url);
      if (!old || !/^\??p\s*=\s*\d+$/i.test(old.title.trim())) continue;
      const patch: Partial<Episode> = {};
      if (item.title && !/^\??p\s*=\s*\d+$/i.test(item.title.trim())) patch.title = item.title;
      if (item.no != null) patch.no = item.no;
      if (item.durationSec && item.durationSec > 0) patch.duration = item.durationSec;
      if (item.coverUrl && !old.cover) patch.cover = item.coverUrl;
      if (Object.keys(patch).length > 0) updateEpisode(old.id, patch);
    }
  }

  let collection: Collection;
  if (existingCollection) {
    collection = existingCollection;
  } else {
    const extra =
      body.newCollection && typeof body.newCollection === "object" && !Array.isArray(body.newCollection)
        ? (body.newCollection as Record<string, unknown>)
        : {};
    const inferredTitle = inferCollectionTitle(items) || "批量导入合集";
    const built = parseCollectionInput({
      ...extra,
      title:
        typeof extra.title === "string" && extra.title.trim()
          ? extra.title.trim()
          : inferredTitle,
      source: "批量导入",
      playable: true,
    });
    if (!built) return fail("合集参数不合法");
    collection = createCollection(built);
  }

  const runOpts = {
    collection,
    isNewCollection,
    resolveVideos,
    items: toImport,
    skippedDetails,
  };
  const wantAsync =
    body.async === true ||
    (resolveVideos && toImport.length > AUTO_ASYNC_RESOLVE_LIMIT);
  if (wantAsync) {
    const job = createBulkImportJob(runOpts);
    return ok({ ...job, collection });
  }
  const result = await runBulkImport(runOpts);
  return ok(result);
}
