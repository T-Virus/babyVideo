import { requireAdmin } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import {
  extractUrlLines,
  inferCollectionTitle,
  normalizeBulkItems,
} from "@/lib/bulk-import";
import {
  expandCollectionPages,
  resolveEpisodeItems,
} from "@/lib/server/collection-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 采集站合集页展开 / 分集逐集回源解析（需后台令牌）：
 * - `url` / `urls` / `raw`：抓取合集入口页 → 依次访问分集页 → 返回逐集包装链接条目；
 * - `items`（+ 可选 `template`）：把列表 HTML / 逐行链接解析出的条目逐集回源，
 *   用每集真实视频源与下一集页面重建包装链接（预览用）。
 */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  if (Array.isArray(body.items)) {
    const items = normalizeBulkItems(body.items);
    if (items.length === 0) return fail("请求体 items 中没有可解析的条目");
    const template = typeof body.template === "string" ? body.template.trim() : "";
    const result = await resolveEpisodeItems(items, template);
    return ok({
      expanded: result.resolved > 0,
      collectionTitle: inferCollectionTitle(result.items),
      coverUrl: result.items.find((it) => it.coverUrl)?.coverUrl || "",
      items: result.items,
      pages: result.resolved,
      total: result.total,
    });
  }
  const inputs: string[] = [];
  if (typeof body.url === "string" && body.url.trim()) inputs.push(body.url.trim());
  if (Array.isArray(body.urls)) {
    for (const u of body.urls) {
      if (typeof u === "string" && u.trim()) inputs.push(u.trim());
    }
  }
  if (inputs.length === 0 && typeof body.raw === "string") {
    inputs.push(...extractUrlLines(body.raw));
  }
  if (inputs.length === 0) {
    return fail("请求体必须包含合集页链接 url / urls / raw");
  }
  const result = await expandCollectionPages(inputs);
  if (!result.expanded || result.items.length === 0) {
    const reason = result.reason ? `：${result.reason}` : "";
    return fail(
      `未能从该页面识别出合集分集列表${reason}（仅支持带剧集列表的采集站播放页）`,
      400
    );
  }
  return ok(result);
}
