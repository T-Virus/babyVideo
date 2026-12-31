// ============================================================
// 统一 Video Source Engine：把分集解析为三端共享的播放清单
// - 单源 / 多码率 HLS / MP4 / DASH / 纯净内嵌统一输出 PlaybackManifest
// - 多码率 HLS 从 master 解析实际变体，逐档生成签名代理地址，
//   三端播放器（hls.js / ExoPlayer / AVPlayer）用同一份清晰度表
// - "auto" 档仍走服务端定档（只保留最高清一路），避免 ABR 低档起播
// ============================================================

import type { Episode } from "@/lib/data";
import {
  hasQuality,
  type PlaybackManifest,
  type PlaybackQuality,
  type PlaybackSource,
} from "@/lib/playback-manifest";
import { playbackPlan } from "@/lib/playback-source";
import {
  refererForUrl,
  signedStreamUrl,
} from "@/lib/server/video-source";

interface HlsVariant {
  width: number;
  height: number;
  bandwidth: number;
  url: string;
}

function absoluteUrl(raw: string, base: string): string {
  try {
    return new URL(raw, base).toString();
  } catch {
    return "";
  }
}

function parseVariants(text: string, base: string): HlsVariant[] {
  const lines = text.split(/\r?\n/);
  const out: HlsVariant[] = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith("#EXT-X-STREAM-INF:")) continue;
    const attrs = t.slice("#EXT-X-STREAM-INF:".length);
    const bandwidth = Number(attrs.match(/BANDWIDTH\s*=\s*(\d+)/i)?.[1] || 0);
    const res = attrs.match(/RESOLUTION\s*=\s*(\d+)\s*x\s*(\d+)/i);
    const width = Number(res?.[1] || 0);
    const height = Number(res?.[2] || 0);
    let j = i + 1;
    while (j < lines.length && (!lines[j].trim() || lines[j].trim().startsWith("#"))) j++;
    if (j >= lines.length) break;
    const url = absoluteUrl(lines[j].trim(), base);
    if (url) out.push({ width, height, bandwidth, url });
    i = j;
  }
  return out;
}

function qualityLabel(height: number, bandwidth: number): string {
  if (height > 0) return `${height}P`;
  if (bandwidth > 0) return `${Math.round(bandwidth / 1000)}kbps`;
  return "原画";
}

const manifestCache = new Map<string, { key: string; at: number; manifest: PlaybackManifest }>();
const MANIFEST_TTL_MS = 60_000;

/** 为单集生成统一播放清单；带 60 秒内存缓存，避免重复拉取 master */
export async function buildPlaybackManifest(episode: Episode): Promise<PlaybackManifest> {
  const cacheKey = `${episode.id}:${episode.videoStream}:${episode.videoUrl}`;
  const hit = manifestCache.get(episode.id);
  if (hit && hit.key === cacheKey && Date.now() - hit.at < MANIFEST_TTL_MS) {
    return hit.manifest;
  }

  const plan = playbackPlan(episode);
  const source: PlaybackSource = {
    type: "embed",
    platform: plan.embedPlatform || "",
    url: plan.embedUrl,
    qualities: [],
  };
  const manifest: PlaybackManifest = {
    videoId: episode.id,
    title: episode.title,
    episode: episode.no,
    defaultQuality: "auto",
    sources: [source],
    supportsSpeed: false,
  };

  if (!plan.src) {
    manifestCache.set(episode.id, { key: cacheKey, at: Date.now(), manifest });
    return manifest;
  }

  const isHls =
    plan.kind === "hls" ||
    /\.m3u8(?:[?#]|$)/i.test(plan.src) ||
    /\.m3u8(?:[?#]|$)/i.test(plan.fallbackSrc);
  const isDash = /\.mpd(?:[?#]|$)/i.test(plan.src) || /\.mpd(?:[?#]|$)/i.test(plan.fallbackSrc);
  source.type = isHls ? "hls" : isDash ? "dash" : "mp4";
  source.platform = episode.videoPlatform || "";
  source.url = plan.src;
  source.qualities = [
    { id: "auto", label: "自动", height: 0, bandwidth: 0, url: plan.src },
  ];
  manifest.supportsSpeed = true;

  // 只有能拿到上游 master 绝对地址时才枚举具体档位（本地文件 / 无缓存流仅提供自动档）
  const master = /^https?:\/\//i.test(plan.fallbackSrc) ? plan.fallbackSrc : "";
  if (isHls && master) {
    const referer = refererForUrl(master, episode.videoPlatform || undefined);
    try {
      const res = await fetch(master, {
        headers: {
          "User-Agent": "Mozilla/5.0",
          Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
          ...(referer ? { Referer: referer } : {}),
        },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const text = (await res.text()).slice(0, 512 * 1024);
        if (text.trimStart().startsWith("#EXTM3U")) {
          const variants = parseVariants(text, res.url || master);
          // 同分辨率只保留最高码率一路，按清晰度降序输出
          const byHeight = new Map<number, HlsVariant>();
          for (const v of variants) {
            if (v.height <= 0) continue;
            const prev = byHeight.get(v.height);
            if (!prev || v.bandwidth > prev.bandwidth) byHeight.set(v.height, v);
          }
          const sorted = [...byHeight.values()].sort(
            (a, b) => b.height - a.height || b.bandwidth - a.bandwidth
          );
          const qualities: PlaybackQuality[] = [
            { id: "auto", label: "自动", height: 0, bandwidth: 0, url: plan.src },
          ];
          for (const v of sorted) {
            qualities.push({
              id: `${v.height}p`,
              label: qualityLabel(v.height, v.bandwidth),
              height: v.height,
              bandwidth: v.bandwidth,
              url: signedStreamUrl(v.url, referer),
            });
          }
          source.qualities = qualities;
        }
      }
    } catch {
      // 上游暂时不可达时保留自动档，不影响起播
    }
  }

  if (manifestCache.size > 500) manifestCache.clear();
  manifestCache.set(episode.id, { key: cacheKey, at: Date.now(), manifest });
  return manifest;
}

export function clearPlaybackManifestCache(episodeId?: string): void {
  if (episodeId) manifestCache.delete(episodeId);
  else manifestCache.clear();
}

export function isValidManifestQuality(
  manifest: PlaybackManifest,
  qualityId: string
): boolean {
  return hasQuality(manifest, qualityId);
}
