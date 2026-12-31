import { fail, ok, readJson } from "@/lib/server/api";
import { getCollection, listFavorites, setFavorite } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 三端收藏：以合集为单位，家庭共享
export async function GET() {
  return ok({ favorites: listFavorites() });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const collectionId =
    typeof body.collectionId === "string" ? body.collectionId.trim() : "";
  if (!collectionId || !getCollection(collectionId)) return fail("合集不存在", 404);
  const favorited = body.favorited === undefined ? true : Boolean(body.favorited);
  return ok({ favorites: setFavorite(collectionId, favorited) });
}

export async function DELETE(req: Request) {
  const body = await readJson(req);
  const collectionId =
    typeof body?.collectionId === "string"
      ? body.collectionId.trim()
      : new URL(req.url).searchParams.get("collectionId") || "";
  if (!collectionId) return fail("缺少 collectionId");
  return ok({ favorites: setFavorite(collectionId, false) });
}
