// ============================================================
// 三端统一播放源清单契约（Web / Android / HarmonyOS 共用）
// 服务端 /api/video/manifest/[id] 返回本结构；
// 客户端只按 defaultQuality 起播，或按用户选择的 quality.id 切换 url。
// ============================================================

export type PlaybackSourceType = "hls" | "mp4" | "dash" | "embed";

export interface PlaybackQuality {
  /** "auto" 表示服务端定档（取片源最高清一路）；其余为 "1080p" / "720p" / "source" 等 */
  id: string;
  /** 面向用户的标签，如 "自动" / "1080P" / "720P" / "原画" */
  label: string;
  /** 像素高度，0 表示自动或未知 */
  height: number;
  /** 变体带宽（bps），0 表示未知 */
  bandwidth: number;
  /** 可直接交给播放器的地址（分档为签名代理地址） */
  url: string;
}

export interface PlaybackSource {
  type: PlaybackSourceType;
  platform: string;
  /** 默认起播地址（auto 档） */
  url: string;
  /** 可用清晰度列表；至少包含 auto 档，多码率 HLS 额外列出各具体档位 */
  qualities: PlaybackQuality[];
}

export interface PlaybackManifest {
  videoId: string;
  title: string;
  episode: number;
  defaultQuality: "auto";
  sources: PlaybackSource[];
  /** 是否支持倍速（纯净内嵌平台不支持） */
  supportsSpeed: boolean;
}

/** 按清晰度 id 取播放地址；找不到时回退默认源 */
export function selectQualityUrl(
  manifest: PlaybackManifest | null | undefined,
  qualityId: string
): string {
  if (!manifest) return "";
  const q = manifest.sources
    .flatMap((s) => s.qualities)
    .find((item) => item.id === qualityId);
  return q?.url || manifest.sources[0]?.url || "";
}

export function hasQuality(
  manifest: PlaybackManifest | null | undefined,
  qualityId: string
): boolean {
  if (!manifest) return false;
  return manifest.sources.some((s) => s.qualities.some((q) => q.id === qualityId));
}

/** 播放页可选倍速档位（三端一致） */
export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export function normalizePlaybackSpeed(value: unknown): PlaybackSpeed {
  const n = Number(value);
  return (PLAYBACK_SPEEDS as readonly number[]).includes(n)
    ? (n as PlaybackSpeed)
    : 1;
}
