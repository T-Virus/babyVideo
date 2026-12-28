import { handleEpisodeVideo } from "@/lib/server/video-playback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; file?: string[] }> };

// HLS 代理地址别名（如 /api/video/<分集ID>/index.m3u8）：
// 部分原生播放器（HarmonyOS Video / Safari）依赖 .m3u8 后缀识别 HLS，与 /api/video/<分集ID> 行为完全一致
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handleEpisodeVideo(req, id);
}
