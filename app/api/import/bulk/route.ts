import { requireAdmin } from "@/lib/server/auth";
import {
  fail,
  ok,
  parseCollectionInput,
  parseEpisodeInput,
  readJson,
} from "@/lib/server/api";
import {
  createCollection,
  createEpisode,
  getCollection,
  listEpisodes,
  updateCollection,
} from "@/lib/server/db";
import {
  assignBulkImportNumbers,
  BULK_IMPORT_MAX_ITEMS,
  BULK_IMPORT_MAX_RAW,
  inferCollectionTitle,
  normalizeBulkItems,
  parseBulkImportText,
  type BulkImportDetail,
  type ParsedImportItem,
} from "@/lib/bulk-import";
import {
  detectPlatformFromUrl,
  downloadCover,
  platformReferer,
  resolveExternalVideo,
  type ResolvedExternalVideo,
} from "@/lib/server/video-source";
import { videoKindLabel, type Collection } from "@/lib/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONCURRENCY = 4;
const DEFAULT_DURATION_SEC = 180;

interface PreparedItem {
  item: ParsedImportItem;
  resolved: ResolvedExternalVideo | null;
  kind: "direct" | "hls" | "page" | "embed";
  platform: string;
  cover: string;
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
  const items = Array.isArray(body.items)
    ? normalizeBulkItems(body.items)
    : parseBulkImportText(raw);
  if (items.length === 0) return fail("未识别到有效视频链接，请检查粘贴内容");
  if (items.length > BULK_IMPORT_MAX_ITEMS) {
    return fail(`单次最多导入 ${BULK_IMPORT_MAX_ITEMS} 条`);
  }

  let collection: Collection | null = null;
  if (typeof body.collectionId === "string" && body.collectionId.trim()) {
    collection = getCollection(body.collectionId.trim());
    if (!collection) return fail("目标合集不存在", 404);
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

  const resolveVideos = body.resolveVideos !== false;
  const skipDuplicates = body.skipDuplicates !== false;
  const allEpisodes = listEpisodes();
  const existingUrls = new Set(
    allEpisodes
      .map((e) => e.videoUrl)
      .filter((u): u is string => Boolean(u))
  );
  // 缺少集数的条目按列表顺序自增；导入已有合集时接续该合集已有最大集数
  const targetMaxNo = collection
    ? allEpisodes
        .filter((e) => e.collectionId === collection!.id)
        .reduce((max, e) => Math.max(max, e.no), 0)
    : 0;
  const numberedItems = assignBulkImportNumbers(items, targetMaxNo);

  const toImport = numberedItems.filter((item) => {
    if (!skipDuplicates) return true;
    if (existingUrls.has(item.url)) return false;
    existingUrls.add(item.url);
    return true;
  });

  const prepared = await mapLimit(toImport, CONCURRENCY, async (item): Promise<PreparedItem> => {
    let resolved: ResolvedExternalVideo | null = null;
    if (resolveVideos) {
      try {
        resolved = await resolveExternalVideo(item.url, { saveCover: true });
      } catch {
        resolved = null;
      }
    }
    const kind = resolved?.kind ?? "page";
    const platform =
      resolved?.platform || item.platform || detectPlatformFromUrl(item.url);
    let cover = resolved?.cover || "";
    if (!cover && item.coverUrl) {
      cover = await downloadCover(item.coverUrl, platformReferer(platform, item.url));
    }
    return { item, resolved, kind, platform, cover };
  });

  const importUrls = new Set(toImport.map((item) => item.url));
  const details: BulkImportDetail[] = [];
  for (const item of numberedItems) {
    if (skipDuplicates && !importUrls.has(item.url)) {
      details.push({ url: item.url, title: item.title, status: "skipped", reason: "已存在相同视频链接" });
    }
  }

  let created = 0;
  let firstCover = "";
  for (let i = 0; i < prepared.length; i++) {
    const p = prepared[i];
    const { item, resolved, kind, platform, cover } = p;
    try {
      const input = parseEpisodeInput({
        collectionId: collection.id,
        no: item.no,
        title: item.title || item.fullTitle || `第 ${item.no} 集`,
        duration:
          resolved?.durationSec && resolved.durationSec > 0
            ? resolved.durationSec
            : DEFAULT_DURATION_SEC,
        pace: collection.pace,
        orientation: collection.orientation ?? "landscape",
        playable: true,
        source: `外链 · ${videoKindLabel(kind, platform)}`,
        videoUrl: item.url,
        videoKind: kind,
        videoPlatform: platform,
        videoEmbed: resolved?.embedUrl || "",
        videoStream: resolved?.streamUrl || "",
        cover,
      });
      if (!input) throw new Error("字段校验失败");
      const ep = createEpisode(input);
      created += 1;
      if (!firstCover && ep.cover) firstCover = ep.cover;
      details.push({ url: item.url, title: item.title, status: "created", episodeId: ep.id });
    } catch (e) {
      details.push({
        url: item.url,
        title: item.title,
        status: "failed",
        reason: e instanceof Error ? e.message : "写入失败",
      });
    }
  }

  // 新建合集时，若解析出封面则顺手用作合集封面
  if (!body.collectionId && firstCover) {
    collection = updateCollection(collection.id, { cover: firstCover }) || collection;
  }

  const failed = details.filter((d) => d.status === "failed").length;
  const skipped = details.filter((d) => d.status === "skipped").length;
  return ok({ collection, created, skipped, failed, details });
}
