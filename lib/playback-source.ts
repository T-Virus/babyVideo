// 统一播放源决策：Web 儿童端、后台管理预览共用；Android / HarmonyOS 遵循同一套回退链
// 播放优先级（三端一致）：
//   1. videoKind === "embed" 且有 videoEmbed → 直接纯净内嵌（需点击起播）
//   2. 否则 file 为可流式地址 → 原生播放 file（通常为 /api/video/<分集ID> 服务端代理）
//      - 代理失败且 file 以 /api/video/ 开头、videoStream 为 http(s) → 客户端直连 videoStream
//      - HLS 识别：videoKind === "hls"、videoStream/page 源含 .m3u8，或源地址含 .m3u8
//      - 代理与直连均失败且存在 videoEmbed → 回退纯净内嵌（仅显示视频画面）
//   3. 都没有 → 无真实片源（儿童端走封面动效，后台预览提示未绑定）

export interface PlaybackSourceFields {
  file: string;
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

export function playbackPlan(
  episode: Partial<PlaybackSourceFields> | null | undefined
): PlaybackPlan {
  const file = episode?.file || "";
  const kind = episode?.videoKind || "";
  const platform = episode?.videoPlatform || "";
  const embed = episode?.videoEmbed || "";
  const stream = episode?.videoStream || "";

  const initialEmbed = kind === "embed" && Boolean(embed);
  const native = isStreamableFile(file) && !initialEmbed;
  // 只有服务端代理分集才需要客户端直连回退（如央视 CDN 拒绝公网主机出口 IP）
  const fallbackSrc =
    native && file.startsWith("/api/video/") && isHttpUrl(stream) ? stream : "";
  const isHls =
    kind === "hls" ||
    (kind === "page" && hasHlsHint(stream)) ||
    hasHlsHint(file) ||
    hasHlsHint(fallbackSrc);

  return {
    hasSource: native || Boolean(embed),
    initialEmbed,
    embedUrl: embed,
    embedPlatform: platform,
    embedFallbackUrl: initialEmbed ? "" : embed,
    src: native ? file : "",
    kind: isHls ? "hls" : kind,
    fallbackSrc,
  };
}
