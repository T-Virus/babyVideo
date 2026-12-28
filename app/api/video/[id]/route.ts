import { handleEpisodeVideo } from "@/lib/server/video-playback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// 外链分集播放代理：Web / Android / HarmonyOS 统一访问 /api/video/<分集ID>
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handleEpisodeVideo(req, id);
}
