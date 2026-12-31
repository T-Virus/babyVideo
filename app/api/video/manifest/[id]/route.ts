import { fail, ok } from "@/lib/server/api";
import { getEpisode } from "@/lib/server/db";
import { buildPlaybackManifest } from "@/lib/server/playback-manifest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// 三端统一播放源清单：客户端按 qualities 选择清晰度，按 supportsSpeed 决定是否开放倍速
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const ep = getEpisode(id);
  if (!ep) return fail("分集不存在", 404);
  return ok(await buildPlaybackManifest(ep));
}
