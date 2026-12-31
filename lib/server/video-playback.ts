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
  isCctvBrokenStream,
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

/** B 站直链带 deadline 时效签名，临近过期时直接回源重解析，避免先发必然失败的请求拖慢起播 */
function streamNearExpiry(raw: string, bufferSec = 180): boolean {
  try {
    const deadline = Number(new URL(raw).searchParams.get("deadline"));
    return (
      Number.isFinite(deadline) &&
      deadline > 0 &&
      deadline * 1000 - Date.now() < bufferSec * 1000
    );
  } catch {
    return false;
  }
}

/**
 * 识别央视历史低清流：网宿 hls_url 只提供 480x270/450kbps 单码率，
 * 或流地址直接落到 /450/ 子列表。命中时自动回源升级到 manifest 里的 720p 线路并回写。
 */
function isCctvLowQualityStream(raw: string, platform: string): boolean {
  if (platform !== "cctv" || !raw) return false;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase();
    if (host === "hls.cntv.lxdns.com" && /\/asp\/hls\/(?:main|450)\//.test(path)) {
      return true;
    }
    return /\/asp\/(?:hls|h5e|enc|enc2|hlsaudio)\/hls\/450\//.test(path);
  } catch {
    return false;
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
  const platform = ep.videoPlatform || "";
  // B 站视频（含历史数据中标为 embed 的条目）统一由服务端解析真实视频流代理输出，
  // 不再让客户端加载 player.bilibili.com 跨域内嵌播放器（会触发 mbplayer SecurityError）
  const isBilibili =
    platform === "bilibili" ||
    /^https?:\/\/(?:www\.|m\.)?bilibili\.com\//i.test(ep.videoUrl || "");
  if (kind === "embed" && !isBilibili) {
    return fail("该分集为平台内嵌视频，请在播放页面内嵌播放器中观看", 415);
  }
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

  // 历史坏流自愈：网宿 enc/enc2/h5e 等线路部分片源 H.264 码流损坏，标准播放器解出彩条花屏。
  // 命中时无条件回源重解析为腾讯云 /asp/hls/ 稳定线路并回写，避免每次播放都花屏。
  const brokenCctv =
    platform === "cctv" &&
    (isCctvBrokenStream(ep.videoStream || "") || isCctvBrokenStream(ep.videoUrl || ""));
  // 仅显式开启 BABY_CCTV_PREFER_HD=1 时才尝试把历史低清升级到更高码率档；
  // 默认保持原稳定线路，避免把可正常解码的腾讯云流升级到会花屏的网宿高清流
  const lowCctv =
    process.env.BABY_CCTV_PREFER_HD === "1" &&
    isCctvLowQualityStream(ep.videoStream || "", platform);

  if (kind === "direct" || kind === "hls") {
    // 平台/包装链接解析出的源保存在 videoStream，videoUrl 保留原始链接
    const stream = ep.videoStream || ep.videoUrl;
    if (brokenCctv || lowCctv) {
      let fresh = "";
      try {
        fresh = await resolvePlaybackStream(ep.videoUrl, true);
      } catch {
        fresh = "";
      }
      if (
        fresh &&
        fresh !== stream &&
        !isCctvBrokenStream(fresh) &&
        !(!brokenCctv && isCctvLowQualityStream(fresh, platform))
      ) {
        updateEpisode(ep.id, { videoStream: fresh });
        return proxyRemote(fresh, req, refererFor(fresh));
      }
    }
    const res = await proxyRemote(stream, req, refererFor(stream));
    // 历史央视流即使未被判为坏线路，也可能因 CDN 拒绝云主机出口而 403/502
    // （如 dhls2.cntv.cdn20.com）。此时回源重解析为稳定线路并回写，播放即自愈。
    if (res.status === 502 && platform === "cctv") {
      let fresh = "";
      try {
        fresh = await resolvePlaybackStream(ep.videoUrl, true);
      } catch {
        fresh = "";
      }
      if (fresh && fresh !== stream && !isCctvBrokenStream(fresh)) {
        updateEpisode(ep.id, { videoStream: fresh });
        return proxyRemote(fresh, req, refererFor(fresh));
      }
    }
    return res;
  }

  // page / B 站 embed：优先使用已保存的视频源，避免每次播放都回源抓页面
  // （外站限流 / 改版 / 页面慢都会让播放直接失败或超过播放器加载超时）
  const saved =
    !brokenCctv &&
    !lowCctv &&
    !streamNearExpiry(ep.videoStream || "") &&
    /^https?:\/\//i.test(ep.videoStream || "")
      ? ep.videoStream || ""
      : "";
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
      updateEpisode(ep.id, { videoStream: fresh, videoKind: "page" });
      return proxyRemote(fresh, req, refererFor(fresh));
    }
    return res;
  }

  let stream = "";
  try {
    stream = await resolvePlaybackStream(ep.videoUrl, true);
  } catch {
    stream = "";
  }
  if (!stream) {
    return fail(
      isBilibili
        ? "暂时无法解析 B 站视频源，请稍后重试"
        : "暂时无法解析该外链的视频源，请稍后重试或改用内嵌播放",
      502
    );
  }
  updateEpisode(ep.id, { videoStream: stream, videoKind: "page" });
  const res = await proxyRemote(stream, req, refererFor(stream));
  // 直链可能带时效签名，CDN 拒绝时再回源解析一次
  if (res.status === 502) {
    let fresh = "";
    try {
      fresh = await resolvePlaybackStream(ep.videoUrl, true);
    } catch {
      fresh = "";
    }
    if (fresh && fresh !== stream) {
      updateEpisode(ep.id, { videoStream: fresh, videoKind: "page" });
      return proxyRemote(fresh, req, refererFor(fresh));
    }
  }
  return res;
}
