import { fail } from "@/lib/server/api";
import { getEpisode } from "@/lib/server/db";
import {
  proxyRemote,
  refererForUrl,
  resolvePlaybackStream,
} from "@/lib/server/video-source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// 外链分集播放代理：双端与浏览器统一访问 /api/video/<分集ID>
// - direct / hls：直接代理原始直链（Range 透传，HLS 自动改写分片地址）
// - page：播放时实时解析平台视频源（带短缓存），失败回退上次解析结果
// - embed：无法给原生播放器提供视频流，返回 415 由页面走纯净内嵌
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const ep = getEpisode(id);
  if (!ep) return fail("分集不存在", 404);
  if (!ep.videoUrl) return fail("该分集不是外链视频", 404);

  const kind = ep.videoKind || "page";
  if (kind === "embed") {
    return fail("该分集为平台内嵌视频，请在播放页面内嵌播放器中观看", 415);
  }
  if (kind === "direct" || kind === "hls") {
    // 平台解析出的 HLS 源（如央视网）保存在 videoStream，videoUrl 保留原始页面链接
    const stream = kind === "hls" ? ep.videoStream || ep.videoUrl : ep.videoUrl;
    return proxyRemote(stream, req, refererForUrl(stream, ep.videoPlatform));
  }

  // page：实时解析（带 2 分钟缓存），失败时回退后台解析时缓存的视频源
  let stream = "";
  try {
    stream = await resolvePlaybackStream(ep.videoUrl);
  } catch {
    stream = "";
  }
  if (!stream) stream = ep.videoStream || "";
  if (!stream) {
    return fail("暂时无法解析该外链的视频源，请稍后重试或改用内嵌播放", 502);
  }
  const referer =
    refererForUrl(stream, ep.videoPlatform) ||
    refererForUrl(ep.videoUrl, ep.videoPlatform);
  return proxyRemote(stream, req, referer);
}
