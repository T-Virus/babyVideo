import { ok } from "@/lib/server/api";
import { listCollections, listEpisodes, resetDemoData } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  resetDemoData();
  return ok({ collections: listCollections(), episodes: listEpisodes() });
}
