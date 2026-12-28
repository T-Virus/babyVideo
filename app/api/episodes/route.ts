import { requireAdmin } from "@/lib/server/auth";
import { fail, ok, parseEpisodeInput, readJson } from "@/lib/server/api";
import { createEpisode, getCollection, listEpisodes } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const id = sp.get("id");
  if (id) {
    const ep = listEpisodes().find((e) => e.id === id);
    return ep ? ok(ep) : fail("分集不存在", 404);
  }
  let items = listEpisodes(sp.get("collectionId") ?? undefined);
  const q = sp.get("q")?.trim().toLowerCase();
  if (q) {
    items = items.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.file.toLowerCase().includes(q) ||
        (e.videoUrl ?? "").toLowerCase().includes(q) ||
        e.source.toLowerCase().includes(q)
    );
  }
  const bind = sp.get("bind");
  if (bind === "bound") items = items.filter((e) => e.file && e.playable);
  if (bind === "pending") items = items.filter((e) => !(e.file && e.playable));
  return ok(items);
}

export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const input = parseEpisodeInput(body);
  if (!input) return fail("分集标题、所属合集等字段不合法");
  if (!getCollection(input.collectionId)) return fail("所属合集不存在", 404);
  return ok(createEpisode(input), 201);
}
