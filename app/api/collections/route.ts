import { requireAdmin } from "@/lib/server/auth";
import { fail, ok, parseCollectionInput, readJson } from "@/lib/server/api";
import { createCollection, getCollection, listCollections } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const id = sp.get("id");
  if (id) {
    const col = getCollection(id);
    return col ? ok(col) : fail("合集不存在", 404);
  }
  let items = listCollections();
  const cat = sp.get("cat");
  if (cat) items = items.filter((c) => c.cat.includes(cat));
  const zone = sp.get("zone");
  if (zone) items = items.filter((c) => c.zones.includes(zone as never));
  const q = sp.get("q")?.trim().toLowerCase();
  if (q) {
    items = items.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.desc.toLowerCase().includes(q)
    );
  }
  return ok(items);
}

export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const input = parseCollectionInput(body);
  if (!input) return fail("合集标题、适用分区等字段不合法");
  return ok(createCollection(input), 201);
}
