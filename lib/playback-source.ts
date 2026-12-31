// 统一播放源决策：Web 儿童端、后台管理预览共用；Android / HarmonyOS 遵循同一套回退链
// 播放优先级（三端一致）：
//   1. videoKind === "embed" 且有 videoEmbed → 直接纯净内嵌（需点击起播）
//   2. 否则 file 为可流式地址 → 原生播放 file（通常为 /api/video/<分集ID> 服务端代理）
//      - 代理失败且 file 以 /api/video/ 开头、videoStream 为 http(s) → 客户端直连 videoStream
//      - HLS 识别：videoKind === "hls"、videoStream/page 源含 .m3u8，或源地址含 .m3u8
//      - 代理与直连均失败且存在 videoEmbed → 回退纯净内嵌（仅显示视频画面）
//   3. 都没有 → 无真实片源（儿童端走封面动效，后台预览提示未绑定）
//   例外：B 站视频始终走原生服务端代理（/api/video/<分集ID>），即使历史数据标为 embed，
//   也不启用 / 不回退 player.bilibili.com 跨域内嵌（其 mbplayer.html 会抛 SecurityError）

export interface PlaybackSourceFields {
  id?: string;
  file: string;
  videoUrl?: string;
  videoKind?: string;
  videoPlatform?: string;
  videoEmbed?: string;
  videoStream?: string;
}

export interface PlaybackPlan {
  /** 是否存在可播放片源（原生或内嵌） */
  hasSource: boolean;
  /** 初始即走纯净内嵌 */
  initialEmbed: boolean;
  /** 纯净内嵌地址（初始内嵌或失败回退均使用） */
  embedUrl: string;
  /** 内嵌播放器所属平台 */
  embedPlatform: string;
  /** 代理 + 直连都失败后可回退的纯净内嵌地址（初始内嵌时为空） */
  embedFallbackUrl: string;
  /** 原生播放地址（初始内嵌时为空） */
  src: string;
  /** 交给播放组件的媒体类型，HLS 自动归一为 "hls" */
  kind: string;
  /** 代理失败时的客户端直连源 */
  fallbackSrc: string;
}

export function isStreamableFile(file: string): boolean {
  return (
    file.startsWith("/api/media/") ||
    file.startsWith("/api/video/") ||
    /^(https?:)?\/\//i.test(file)
  );
}

export function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export function hasHlsHint(url: string): boolean {
  return /\.m3u8(?:[?#]|$)/i.test(url);
}

const CCTV_HOST_SUFFIXES = [
  "cntv.cn",
  "cntv.com",
  "cctv.cn",
  "cdn20.com",
  "lxdns.com",
  "qcloudcdn.com",
  "kcdnvip.com",
];

/**
 * 客户端直连回退地址修正（央视）：
 * 库中历史 videoStream 可能是网宿 enc / enc2 / h5e / hlsaudio 或 cdn20 线路（码流损坏且对部分网络 403），
 * 直接拿来回退必然失败；改写成同 GUID 的腾讯云 /asp/hls/ 兼容线路（央视 CDN 允许 CORS 直连）。
 * 已经是 lxdns / qcloudcdn 的 /asp/hls/ 稳定线路时原样返回。
 */
export function cctvClientFallback(stream: string): string {
  if (!stream) return "";
  try {
    const u = new URL(stream);
    const host = u.hostname.toLowerCase();
    if (!CCTV_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`))) return stream;
    const m = u.pathname.match(/\/asp\/(?:(?:h5e|enc|enc2|hlsaudio)\/hls|hls)\/(.+)$/i);
    if (!m) return stream;
    const brokenPath = /\/asp\/(?:h5e|enc|enc2|hlsaudio)\/hls\//i.test(u.pathname);
    if (!brokenPath && !host.endsWith("cdn20.com")) return stream;
    // 主列表（/asp/hls/main/<tail>/main.m3u8）改写到同 GUID 的 850 档兼容线路（实测可正常解码，且列表/分片均允许跨域）
    const mainMatch = m[1].match(/^main\/(.+)\/main\.m3u8$/i);
    if (mainMatch) return `https://newcntv.qcloudcdn.com/asp/hls/850/${mainMatch[1]}/850.m3u8`;
    return `https://newcntv.qcloudcdn.com/asp/hls/${m[1]}${u.search || ""}`;
  } catch {
    return stream;
  }
}

export function playbackPlan(
  episode: Partial<PlaybackSourceFields> | null | undefined
): PlaybackPlan {
  const file = episode?.file || "";
  const kind = episode?.videoKind || "";
  const platform = episode?.videoPlatform || "";
  const embed = episode?.videoEmbed || "";
  const stream = episode?.videoStream || "";

  // B 站视频页由服务端解析真实视频流并代理输出（/api/video/<分集ID>），
  // 不走 player.bilibili.com 跨域内嵌：其 mbplayer.html 在非 bilibili.com 域名的
  // iframe 中会向父窗口写 window.player，直接抛 SecurityError 导致无法播放。
  const bilibiliNative =
    (platform === "bilibili" ||
      /^https?:\/\/(?:www\.|m\.)?bilibili\.com\//i.test(episode?.videoUrl || "")) &&
    Boolean(episode?.videoUrl);

  const initialEmbed = kind === "embed" && Boolean(embed) && !bilibiliNative;
  const native =
    (isStreamableFile(file) || (bilibiliNative && Boolean(episode?.id))) &&
    !initialEmbed;
  // 只有服务端代理分集才需要客户端直连回退（如央视 CDN 拒绝公网主机出口 IP）
  const fallbackSrc =
    native && (file || "").startsWith("/api/video/") && isHttpUrl(stream)
      ? cctvClientFallback(stream)
      : "";
  const isHls =
    kind === "hls" ||
    (kind === "page" && hasHlsHint(stream)) ||
    hasHlsHint(file) ||
    hasHlsHint(fallbackSrc) ||
    hasHlsHint(episode?.videoUrl || "");

  return {
    hasSource: native || Boolean(embed),
    initialEmbed,
    embedUrl: embed,
    embedPlatform: platform,
    // B 站签名直链过期时由服务端自动重解析，不回退到跨域内嵌播放器
    embedFallbackUrl: initialEmbed || bilibiliNative ? "" : embed,
    src: native ? file || `/api/video/${episode?.id}` : "",
    kind: isHls ? "hls" : kind,
    fallbackSrc,
  };
}
