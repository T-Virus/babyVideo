"use client";

import { useEffect, useState } from "react";
import { coverOf, type Collection, type Episode, type Orientation } from "@/lib/data";
import {
  PREVIEW_DEVICES,
  aspectOfOrientation,
  orientationLabel,
  ratioLabel,
  suggestOrientation,
  type PreviewDevice,
  type VideoMeta,
} from "@/lib/media-aspect";
import { Cover } from "@/components/Cover";
import { CleanEmbed } from "@/components/clean-embed";
import { SourceVideo } from "@/components/source-video";
import { Modal } from "@/components/modal";
import { playbackPlan } from "@/lib/playback-source";

function metaOfDomain(file: string): string {
  try {
    return new URL(file, window.location.href).host || "本地文件";
  } catch {
    return "本地文件";
  }
}

export function VideoPreviewModal({
  episode,
  collection,
  onClose,
}: {
  episode: Episode;
  collection: Collection;
  onClose: () => void;
}) {
  const effective: Orientation =
    episode.orientation || collection.orientation || "landscape";
  const [device, setDevice] = useState<PreviewDevice>(
    effective === "portrait" ? "phone" : "wide"
  );
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [error, setError] = useState(false);
  const [embedPlaying, setEmbedPlaying] = useState(false);
  const [fallbackEmbed, setFallbackEmbed] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  // 与 Web 儿童端 / Android / HarmonyOS 共用同一套播放源与回退决策
  const plan = playbackPlan(episode);

  useEffect(() => {
    setMeta(null);
    setError(false);
    setEmbedPlaying(false);
    setFallbackEmbed(false);
    setReloadNonce(0);
  }, [episode.id]);

  const preset = PREVIEW_DEVICES.find((d) => d.id === device)!;
  const ratioStr =
    device === "native"
      ? meta && meta.height > 0
        ? `${meta.width} / ${meta.height}`
        : aspectOfOrientation(effective)
      : preset.ratio;
  const [rw, rh] = ratioStr.split("/").map((s) => Number(s.trim()));
  const ratioNum = rw && rh ? rw / rh : 16 / 9;
  const hasVideo = plan.hasSource;
  const showEmbed = plan.initialEmbed || (fallbackEmbed && Boolean(plan.embedFallbackUrl));
  const embedUrl = showEmbed ? plan.embedUrl : "";
  const showNative = !showEmbed && Boolean(plan.src) && !error;
  const suggested = meta ? suggestOrientation(meta.width, meta.height) : null;
  const mismatch = Boolean(suggested && suggested !== effective);

  // SourceVideo 已按 fallbackSrc 先尝试客户端直连；直连也失败才进入此回调
  const handlePlayError = () => {
    if (plan.embedFallbackUrl) {
      setFallbackEmbed(true);
      setEmbedPlaying(false);
      setMeta(null);
      setError(false);
    } else {
      setError(true);
    }
  };

  const retry = () => {
    setError(false);
    setFallbackEmbed(false);
    setEmbedPlaying(false);
    setMeta(null);
    setReloadNonce((n) => n + 1);
  };

  return (
    <Modal
      size="xl"
      zIndex={80}
      backdrop="bg-slate-900/75 backdrop-blur-[2px]"
      panelClassName="rounded-2xl max-h-[94dvh]"
      contentClassName="flex-1 min-h-0 flex flex-col overflow-hidden"
      title={`第 ${episode.no} 集 · ${episode.title}`}
      subtitle={`${collection.title} · 当前播放方向 ${orientationLabel(effective)}`}
      headerExtra={
        <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-500 flex items-center justify-center text-lg shrink-0">
          ▶️
        </span>
      }
      closeAriaLabel="关闭预览"
      ariaLabel="视频多尺寸预览"
      onClose={onClose}
    >
      {/* 设备尺寸切换 */}
        <div className="shrink-0 px-3 sm:px-6 py-2.5 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden">
          <span className="text-[11px] font-bold text-slate-400 shrink-0 mr-1">
            展示尺寸
          </span>
          {PREVIEW_DEVICES.map((d) => (
            <button
              key={d.id}
              onClick={() => setDevice(d.id)}
              className={`h-8 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition ${
                device === d.id
                  ? "bg-blue-500 text-white"
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              }`}
              title={`${d.label} · ${d.size}`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* 预览舞台：按选定比例缩放，同时受宽度与视口高度约束 */}
        <div className="flex-1 min-h-0 bg-[#eef1f6] flex items-center justify-center p-3 sm:p-5 overflow-hidden">
          <div
            className="relative rounded-xl overflow-hidden border-[6px] border-slate-800 bg-black shadow-lg"
            style={{
              aspectRatio: ratioStr,
              width: `min(100%, calc(52dvh * ${ratioNum}))`,
              maxWidth: "100%",
              maxHeight: "52dvh",
            }}
          >
            {showEmbed && embedUrl ? (
              <div className="absolute inset-0">
                <CleanEmbed
                  url={embedUrl}
                  platform={plan.embedPlatform}
                  playing={embedPlaying}
                  poster={coverOf(collection, episode).cover || undefined}
                  title={`第 ${episode.no} 集 · ${episode.title}`}
                />
                {!embedPlaying && (
                  <button
                    type="button"
                    onClick={() => setEmbedPlaying(true)}
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 text-white"
                  >
                    <span className="w-16 h-16 rounded-full bg-[#4DA8FF] flex items-center justify-center text-2xl shadow-[0_6px_16px_rgba(77,168,255,0.4)]">
                      ▶
                    </span>
                    <span className="text-xs font-bold">播放视频源（纯净内嵌）</span>
                  </button>
                )}
              </div>
            ) : showNative ? (
              <SourceVideo
                key={`${episode.id}-${plan.src}-${reloadNonce}`}
                src={plan.src}
                kind={plan.kind}
                fallbackSrc={plan.fallbackSrc}
                reloadKey={reloadNonce}
                poster={coverOf(collection, episode).cover || undefined}
                controls
                className="absolute inset-0 w-full h-full object-contain bg-black"
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  if (v.videoWidth > 0 && v.videoHeight > 0) {
                    setMeta({
                      width: v.videoWidth,
                      height: v.videoHeight,
                      duration: Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null,
                      orientation: suggestOrientation(v.videoWidth, v.videoHeight),
                      ratio: ratioLabel(v.videoWidth, v.videoHeight),
                    });
                  }
                }}
                onError={handlePlayError}
                onFatalError={handlePlayError}
              />
            ) : (
              <div className="relative w-full h-full">
                <Cover
                  spec={coverOf(collection, episode)}
                  fallbackCover={collection.cover}
                  orientation={effective}
                  fit="contain"
                  emojiSize="text-5xl sm:text-7xl"
                  className="w-full h-full rounded-none"
                  footer={hasVideo ? undefined : "尚未绑定视频文件"}
                />
                {error && hasVideo && (
                  <div className="absolute inset-0 bg-slate-900/80 text-white flex flex-col items-center justify-center gap-1 text-center p-3">
                    <span className="text-3xl">📵</span>
                    <span className="text-xs font-bold">视频加载失败</span>
                    <span className="text-[11px] text-white/60">
                      {metaOfDomain(plan.src || episode.file)}
                    </span>
                    <button
                      type="button"
                      onClick={retry}
                      className="mt-2 px-3 py-1 rounded-lg bg-blue-500 text-xs font-bold hover:bg-blue-600"
                    >
                      ↻ 重试播放
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 信息条 */}
        <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] sm:text-xs font-bold text-slate-500">
          <span>
            画框：{preset.label} {preset.size !== "自动" ? `(${preset.size})` : ""}
          </span>
          {meta ? (
            <>
              <span className="text-slate-700">
                原片：{meta.width} × {meta.height} ({meta.ratio})
              </span>
              <span className="text-blue-600">
                建议{suggested === "portrait" ? "竖屏 9:16" : "横屏 16:9"}
              </span>
              {mismatch && (
                <span className="text-amber-600">
                  ⚠ 与当前设置不一致，建议在分集编辑中调整播放方向
                </span>
              )}
            </>
          ) : showEmbed ? (
            <span className="text-slate-500">
              平台纯净内嵌播放（仅显示视频画面）
              {plan.embedUrl ? ` · ${plan.embedUrl}` : ""}
            </span>
          ) : (
            <span className="text-slate-400">
              {hasVideo ? "读取原片分辨率中…" : "绑定视频后可查看真实分辨率与适配建议"}
            </span>
          )}
        </div>
    </Modal>
  );
}
