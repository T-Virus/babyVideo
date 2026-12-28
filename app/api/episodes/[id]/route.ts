import { requireAdmin } from "@/lib/server/auth";
import { fail, ok, parseEpisodePatch, readJson } from "@/lib/server/api";
import { deleteEpisode, getCollection, getEpisode, updateEpisode } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const ep = getEpisode(id);
  return ep ? ok(ep) : fail("分集不存在", 404);
}

export async function PATCH(req: Request, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const patch = parseEpisodePatch(body);
  if (!patch || Object.keys(patch).length === 0) return fail("没有可更新的合法字段");
  if (patch.collectionId && !getCollection(patch.collectionId)) {
    return fail("所属合集不存在", 404);
  }
  const next = updateEpisode(id, patch);
  return next ? ok(next) : fail("分集不存在", 404);
}

export async function DELETE(req: Request, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  return deleteEpisode(id) ? ok({ id }) : fail("分集不存在", 404);
}
