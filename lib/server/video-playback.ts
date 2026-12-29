// ============================================================
// 外链分集播放代理（/api/video/<分集ID> 与 /api/video/<分集ID>/index.m3u8 共用）
// - direct / hls：直接代理原始直链（Range 透传，HLS 自动改写分片地址）
// - page：优先使用已保存的视频源，失效时才回源重新解析，解析成功后回写缓存
// - embed：无法给原生播放器提供视频流，返回 415 由页面走纯净内嵌
// - 通用网页解析出的流用「来源页」作 Referer，兼容站点防盗链
// ============================================================

import { fail } from "@/lib/server/api";
import { getEpisode, updateEpisode } from "@/lib/server/db";
import {
  platformReferer,
  proxyRemote,
  resolvePlaybackStream,
} from "@/lib/server/video-source";

function originOf(raw: string): string {
  try {
    return `${new URL(raw).origin}/`;
  } catch {
    return "";
  }
}

/** 播放器包装链接（如 dqplayer `?v=<m3u8>&next=<来源页>`）的来源页 Origin 作 Referer */
function wrapperRefererOf(raw: string): string {
  try {
    const u = new URL(raw);
    for (const key of ["next", "ref", "referer", "referrer"]) {
      const value = u.searchParams.get(key) || "";
      if (/^https?:\/\//i.test(value)) {
        try {
          return `${new URL(value).origin}/`;
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
  return "";
}

export async function handleEpisodeVideo(req: Request, id: string): Promise<Response> {
  const ep = getEpisode(id);
  if (!ep) return fail("分集不存在", 404);
  if (!ep.videoUrl) return fail("该分集不是外链视频", 404);

  const kind = ep.videoKind || "page";
  if (kind === "embed") {
    return fail("该分集为平台内嵌视频，请在播放页面内嵌播放器中观看", 415);
  }

  const platform = ep.videoPlatform || "";
  // 平台解析出的流（央视等）按平台约定补 Referer；通用网页解析出的流用来源页做 Referer，
  // 用 CDN 自身当 Referer 最容易被防盗链判成盗链（站点通常只放行来源页或空 Referer）
  const refererFor = (stream: string): string => {
    if (platform && platform !== "generic") {
      return platformReferer(platform, ep.videoUrl || stream);
    }
    // 包装链接的 next 参数是来源播放页，优先用其 Origin；否则退回包装页 / 流自身 Origin
    return (
      wrapperRefererOf(ep.videoUrl || "") ||
      originOf(ep.videoUrl || "") ||
      originOf(stream)
    );
  };

  if (kind === "direct" || kind === "hls") {
    // 平台/包装链接解析出的源保存在 videoStream，videoUrl 保留原始链接
    const stream = ep.videoStream || ep.videoUrl;
    return proxyRemote(stream, req, refererFor(stream));
  }

  // page：优先使用已保存的视频源，避免每次播放都回源抓页面
  // （外站限流 / 改版 / 页面慢都会让播放直接失败或超过播放器加载超时）
  const saved = /^https?:\/\//i.test(ep.videoStream || "") ? ep.videoStream || "" : "";
  if (saved) {
    const res = await proxyRemote(saved, req, refererFor(saved));
    if (res.status !== 502) return res;
    // 已保存的地址可能已失效（带时效参数的源）：回源重新解析一次
    let fresh = "";
    try {
      fresh = await resolvePlaybackStream(ep.videoUrl, true);
    } catch {
      fresh = "";
    }
    if (fresh && fresh !== saved) {
      updateEpisode(ep.id, { videoStream: fresh });
      return proxyRemote(fresh, req, refererFor(fresh));
    }
    return res;
  }

  let stream = "";
  try {
    stream = await resolvePlaybackStream(ep.videoUrl);
  } catch {
    stream = "";
  }
  if (stream) updateEpisode(ep.id, { videoStream: stream });
  if (!stream) {
    return fail("暂时无法解析该外链的视频源，请稍后重试或改用内嵌播放", 502);
  }
  return proxyRemote(stream, req, refererFor(stream));
}
