import { requireAdmin } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import { extractUrlLines } from "@/lib/bulk-import";
import { expandCollectionPages } from "@/lib/server/collection-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 采集站合集页展开：抓取入口页 → 依次访问分集页 → 返回逐集包装链接条目（需后台令牌）。
 * 支持三种传参：`url`（单条）、`urls`（多条数组）或 `raw`（多行文本，每行一条链接）。
 */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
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
    return fail("未能从该页面识别出合集分集列表（仅支持带剧集列表的采集站播放页）", 400);
  }
  return ok(result);
}
