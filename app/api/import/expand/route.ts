import { requireAdmin } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import { expandCollectionPage } from "@/lib/server/collection-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 采集站合集页展开：抓取入口页 → 依次访问分集页 → 返回逐集包装链接条目（需后台令牌） */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body || typeof body.url !== "string" || !body.url.trim()) {
    return fail("请求体必须包含合集页链接 url");
  }
  const result = await expandCollectionPage(body.url.trim());
  if (!result.expanded || result.items.length === 0) {
    return fail("未能从该页面识别出合集分集列表（仅支持带剧集列表的采集站播放页）", 400);
  }
  return ok(result);
}
