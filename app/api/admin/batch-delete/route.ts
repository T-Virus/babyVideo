import { requireAdmin } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import { deleteCollections, deleteEpisodes } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IDS = 500;

/** 后台批量删除：合集（级联分集）或分集，需后台授权 */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");

  const type = body.type;
  if (type !== "collections" && type !== "episodes") {
    return fail("删除类型必须为 collections 或 episodes");
  }
  if (!Array.isArray(body.ids)) return fail("ids 必须为数组");
  const ids = [
    ...new Set(
      body.ids
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim())
        .filter(Boolean)
    ),
  ];
  if (ids.length === 0) return fail("请先选择要删除的条目");
  if (ids.length > MAX_IDS) return fail(`单次最多删除 ${MAX_IDS} 条`);

  const deleted =
    type === "collections" ? deleteCollections(ids) : deleteEpisodes(ids);
  return ok({ deleted, requested: ids.length });
}
