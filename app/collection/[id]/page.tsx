"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { fmtDuration } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import {
  visibleCollection,
  evaluate,
  episodeRanges,
  episodeRangeIndexOfNo,
  type GateContext,
} from "@/lib/core";
import {
  collectionResume,
  getActiveRange,
  getWatchProgress,
  isProgressCompleted,
  lastPlayedEpisode,
  RESUME_MIN_SEC,
  setActiveRange,
  type ResumeTarget,
} from "@/lib/watch-progress";
import { Cover } from "@/components/Cover";

export default function CollectionPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { collections, episodes, episodesOf, totalDurationOf, favorites, toggleFavorite } = useContent();
  const collection = collections.find((c) => c.id === params.id);
  const {
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    sessionUsedSec,
    paceOnly,
    blockExternalLinks,
    dailyLocked,
  } = useBaby();
  // 本地观看记录只在客户端读取，避免 SSR 水合不一致
  const [resume, setResume] = useState<ResumeTarget | null>(null);
  const [progressReady, setProgressReady] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [clampedDesc, setClampedDesc] = useState<string | null>(null);
  const [activeRange, setActiveRangeState] = useState(0);
  const descRef = useRef<HTMLParagraphElement>(null);
  const desc = collection?.desc || "适合宝宝的动画合集";
  const eps = useMemo(() => episodesOf(params.id), [episodesOf, params.id]);
  const ranges = useMemo(() => episodeRanges(eps), [eps]);
  // 最近一次播放回显（首屏水合前不读 localStorage）
  const lastPlayed = useMemo(
    () => (progressReady && collection ? lastPlayedEpisode(collection.id, eps) : null),
    [collection, eps, progressReady]
  );
  const resumeEp = resume
    ? eps.find((e) => e.id === resume.episodeId && e.file && e.playable)
    : null;

  useEffect(() => {
    setDescExpanded(false);
    setClampedDesc(null);
  }, [params.id]);

  // 分段初始定位：手动选过则恢复；否则按上次播放的续播分集定位，无记录则「全部」
  useEffect(() => {
    if (!progressReady) return;
    const saved = getActiveRange(params.id);
    if (saved !== null) {
      setActiveRangeState(saved);
    } else if (lastPlayed && resumeEp) {
      const idx = episodeRangeIndexOfNo(ranges, resumeEp.no);
      setActiveRangeState(idx >= 0 ? idx + 1 : 0);
    } else {
      setActiveRangeState(0);
    }
  }, [params.id, progressReady, lastPlayed, resumeEp, ranges]);

  // 按实际可用宽度测量 2 行可容纳的字符数：只有真正被截断时才显示内联「…展开」
  const recalcDesc = useCallback(() => {
    const el = descRef.current;
    if (!el || descExpanded) return;
    const w = el.clientWidth;
    if (w <= 0) return;
    const style = getComputedStyle(el);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const suffixW = ctx.measureText("…展开").width;
    let line = 0;
    let used = 0;
    let cut = 0;
    for (let i = 0; i < desc.length; i++) {
      const ch = desc[i];
      if (ch === "\n") {
        line += 1;
        used = 0;
        if (line >= 2) break;
        cut = i + 1;
        continue;
      }
      const cw = ctx.measureText(ch).width;
      const limit = line === 1 ? w - suffixW : w;
      if (used + cw > limit) {
        if (line === 1) break;
        line += 1;
        used = cw;
        if (used > w - suffixW) break;
      } else {
        used += cw;
      }
      cut = i + 1;
    }
    setClampedDesc(cut < desc.length ? desc.slice(0, cut).trimEnd() : null);
  }, [desc, descExpanded]);

  useEffect(() => {
    const el = descRef.current;
    if (!el) return;
    recalcDesc();
    const ro = new ResizeObserver(() => recalcDesc());
    ro.observe(el);
    return () => ro.disconnect();
  }, [recalcDesc]);

  // 每日锁定后深链进入合集页，统一跳「今天看完啦」
  useEffect(() => {
    if (dailyLocked) router.replace("/end?type=daily");
  }, [dailyLocked, router]);

  useEffect(() => {
    if (!collection) return;
    const ctx: GateContext = {
      age,
      zone,
      dailyUsedSec,
      sessionUsedSec,
      dailyLimitSec,
      onceLimitSec,
      dailyLocked,
      paceOnly,
    };
    // 续播只在当前可见 / 可看的分集里挑，避免推荐到年龄或节奏过滤掉的分集
    const candidates = episodes.filter(
      (e) =>
        e.collectionId === collection.id &&
        evaluate(e, collection, ctx) !== "NotVisible"
    );
    setResume(collectionResume(collection.id, candidates));
    setProgressReady(true);
  }, [
    collection,
    episodes,
    age,
    zone,
    dailyUsedSec,
    sessionUsedSec,
    dailyLimitSec,
    onceLimitSec,
    dailyLocked,
    paceOnly,
  ]);

  const gateCtx: GateContext = {
    age,
    zone,
    dailyUsedSec,
    sessionUsedSec,
    dailyLimitSec,
    onceLimitSec,
    dailyLocked,
    paceOnly,
    blockExternalLinks,
  };

  if (dailyLocked) return null;

  if (!collection) {
    return (
      <main className="min-h-[100dvh] bg-[#FFFCF6] flex items-center justify-center p-5">
        <div className="kid-card kid-card-lg w-full max-w-sm px-6 py-10 text-center animate-pop">
          <div className="mx-auto w-20 h-20 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[38px]">
            😕
          </div>
          <p className="mt-4 text-[22px] font-bold text-[#51483F]">找不到这个合集</p>
          <p className="mt-2 text-[16px] text-[#6B5E52]">可能已被删除或链接有误</p>
          <Link href="/" className="k-btn k-btn-primary k-btn-block mt-6">
            返回首页
          </Link>
        </div>
      </main>
    );
  }

  if (!visibleCollection(collection, gateCtx)) {
    return (
      <main className="min-h-[100dvh] bg-[#FFFCF6] flex items-center justify-center p-5">
        <div className="kid-card kid-card-lg w-full max-w-sm px-6 py-10 text-center animate-pop">
          <div className="mx-auto w-20 h-20 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[38px]">
            🔒
          </div>
          <p className="mt-4 text-[22px] font-bold text-[#51483F]">这个合集暂时不能看</p>
          <p className="mt-2 text-[16px] text-[#6B5E52]">
            换个适合宝宝的动画吧
          </p>
          <Link href="/" className="k-btn k-btn-primary k-btn-block mt-6">
            返回首页
          </Link>
        </div>
      </main>
    );
  }

  const totalSec = totalDurationOf(collection.id);
  // 选集 Tab：全部（默认）+ 1~10 / 11~20……
  const tabLabels = ["全部", ...ranges.map((r) => r.label)];
  const safeRange = Math.min(Math.max(0, activeRange), ranges.length);
  const visibleEps = safeRange === 0 ? eps : ranges[safeRange - 1].items;
  const lastPct =
    lastPlayed && lastPlayed.durationSec > 0
      ? Math.min(100, Math.round((lastPlayed.posSec / lastPlayed.durationSec) * 100))
      : 0;

  return (
    <main className="kid-shell bg-[#FFFCF6] text-[#51483F]">
      <div className="mx-auto w-full max-w-[1120px] h-full flex flex-col px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        {/* 顶栏：返回 + 右对齐合集名称 */}
        <header className="shrink-0 flex items-center gap-3">
          <Link href="/" className="k-icon-btn" aria-label="返回首页">
            ←
          </Link>
          <h1 className="flex-1 min-w-0 text-right text-[18px] sm:text-[21px] font-bold text-[#51483F] truncate">
            {collection.title}
          </h1>
          <button
            onClick={() => void toggleFavorite(collection.id)}
            className="k-icon-btn"
            aria-label={favorites.includes(collection.id) ? "取消收藏" : "收藏合集"}
            aria-pressed={favorites.includes(collection.id)}
          >
            {favorites.includes(collection.id) ? "★" : "☆"}
          </button>
        </header>

        {/* 合集信息卡：仅上半部分（封面区）点击即续播 / 看第一集；下半部分信息区与展开按钮不触发播放 */}
        <section className="relative shrink-0 kid-card overflow-hidden mt-3">
          <div className="relative z-10 pointer-events-none">
            <div className="relative h-[132px] sm:h-[200px] w-full">
              <Cover
                spec={collection}
                orientation={collection.orientation}
                aspect="auto"
                fit={collection.orientation === "portrait" ? "contain" : "cover"}
                className="!h-full !w-full"
                emojiSize="text-5xl sm:text-6xl"
              />
              <Link
                href={resumeEp ? `/player/${resumeEp.id}` : "#"}
                onClick={(e) => {
                  if (dailyLocked) {
                    e.preventDefault();
                    router.push("/end?type=daily");
                  } else if (!resumeEp) {
                    e.preventDefault();
                  }
                }}
                aria-label="播放合集"
                className="absolute inset-0 z-10 pointer-events-auto"
              />
              {lastPlayed && (
                <span className="absolute bottom-4 left-3 max-w-[calc(100%-88px)] px-2.5 py-1 rounded-[12px] bg-[#51483F]/65 text-white text-[12px] font-semibold leading-none backdrop-blur-sm truncate">
                  上次播放 第 {lastPlayed.no} 集
                  {lastPlayed.posSec > 0 ? ` · ${fmtDuration(lastPlayed.posSec)}` : ""}
                </span>
              )}
              {resumeEp && (
                <span className="absolute bottom-4 right-3 w-14 h-14 rounded-full bg-[#FFB879] border-[3px] border-white text-[#51483F] text-[22px] flex items-center justify-center pl-0.5 shadow-[0_6px_18px_rgba(255,150,60,0.45)]">
                  ▶
                </span>
              )}
              {lastPlayed && lastPct > 0 && (
                <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/45">
                  <span
                    className="block h-full bg-[#FFB879]"
                    style={{ width: `${lastPct}%` }}
                  />
                </span>
              )}
            </div>
            <div className="px-4 sm:px-5 py-3.5 sm:py-4">
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
                <span className="k-tag bg-[#FFFDF8] border border-[#F0E9DF] text-[#6B5E52]">
                  📺 共 {eps.length} 集
                </span>
                {totalSec > 0 && (
                  <span className="k-tag bg-[#FFFDF8] border border-[#F0E9DF] text-[#6B5E52]">
                    ⏱ {fmtDuration(totalSec)}
                  </span>
                )}
              </div>
              <p
                ref={descRef}
                className={`text-[15px] sm:text-[16px] leading-[1.5] text-[#6B5E52] whitespace-pre-line ${
                  descExpanded ? "" : "line-clamp-2"
                }`}
              >
                {descExpanded ? desc : (clampedDesc ?? desc)}
                {clampedDesc !== null && !descExpanded && (
                  <>
                    <span aria-hidden="true">…</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDescExpanded(true);
                      }}
                      className="pointer-events-auto relative z-20 ml-0.5 inline align-baseline bg-transparent p-0 text-[14px] font-semibold text-[#A85710] hover:underline"
                      aria-expanded={false}
                    >
                      展开
                    </button>
                  </>
                )}
                {clampedDesc !== null && descExpanded && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDescExpanded(false);
                    }}
                    className="pointer-events-auto relative z-20 ml-1 inline align-baseline bg-transparent p-0 text-[14px] font-semibold text-[#A85710] hover:underline"
                    aria-expanded={true}
                  >
                    收起
                  </button>
                )}
              </p>
            </div>
          </div>
        </section>

        {/* 选集：全部（默认）+ 1~10、11~20…… 分段 Tab + 数字方块 */}
        <section className="mt-4 flex-1 min-h-0 flex flex-col">
          <div className="shrink-0 flex items-baseline justify-between gap-2 mb-2.5">
            <h2 className="text-[18px] sm:text-[20px] font-bold leading-tight text-[#51483F]">
              选集
            </h2>
            <span className="text-[14px] font-semibold text-[#6B5E52]">
              {safeRange > 0
                ? `第 ${ranges[safeRange - 1].label} 集 · 共 ${eps.length} 集`
                : `共 ${eps.length} 集`}
            </span>
          </div>

          {eps.length > 0 ? (
            <>
              <div className="shrink-0 kid-ep-tabs mb-3">
                {tabLabels.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setActiveRangeState(idx);
                      setActiveRange(params.id, idx);
                    }}
                    aria-pressed={idx === safeRange}
                    className={`kid-ep-tab ${
                      idx === safeRange
                        ? "bg-[#FFB879] text-[#51483F] shadow-[0_6px_16px_rgba(255,150,60,0.35)]"
                        : "bg-white text-[#A85710] border-[#FFDFB8] shadow-[0_2px_10px_rgba(90,75,55,0.06)] hover:bg-[#FFF1E0]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="kid-ep-grid pb-1">
                  {visibleEps.map((ep) => {
                    const canPlay = Boolean(ep.file && ep.playable);
                    const saved = progressReady ? getWatchProgress(ep.id) : null;
                    const done = isProgressCompleted(saved);
                    const inProgress = Boolean(
                      saved && !done && saved.posSec >= RESUME_MIN_SEC
                    );
                    const current = resumeEp?.id === ep.id;
                    return (
                      <Link
                        key={ep.id}
                        href={`/player/${ep.id}`}
                        onClick={(e) => {
                          if (dailyLocked) {
                            e.preventDefault();
                            router.push("/end?type=daily");
                          } else if (!canPlay) {
                            e.preventDefault();
                          }
                        }}
                        aria-label={`第 ${ep.no} 集 · ${ep.title}`}
                        className={`kid-ep-cell ${
                          current
                            ? "bg-[#FFB879] text-[#51483F] border-[#F09A4A] shadow-[0_6px_16px_rgba(255,150,60,0.4)]"
                            : inProgress
                            ? "bg-[#FFF1E0] text-[#A85710] border-[#FFB879]"
                            : canPlay
                            ? "bg-[#FFF1E0] text-[#A85710] border-[#FFDFB8] hover:bg-[#FFE3C8]"
                            : "bg-[#FFFDF8] text-[#7E7163] border-[#EDE4D8] opacity-70"
                        } ${dailyLocked || !canPlay ? "opacity-60" : ""}`}
                      >
                        <span className="kid-ep-no">{String(ep.no).padStart(2, "0")}</span>
                        {inProgress && (
                          <span
                            className={`absolute bottom-1.5 w-1.5 h-1.5 rounded-full ${
                              current ? "bg-[#51483F]" : "bg-[#FFB879]"
                            }`}
                          />
                        )}
                        {done && (
                          <span className="absolute top-1 right-1 text-[10px] leading-none text-[#247A55]">
                            ✓
                          </span>
                        )}
                        {!canPlay && (
                          <span className="absolute top-1 right-1 text-[10px] leading-none">
                            🔒
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
              <div className="kid-card kid-card-lg px-6 py-10 sm:py-12 text-center">
                <div className="mx-auto w-20 h-20 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[38px]">
                  📼
                </div>
                <p className="mt-4 text-[20px] sm:text-[22px] font-semibold text-[#51483F]">
                  还没有分集
                </p>
                <p className="mt-1.5 text-[15px] sm:text-[16px] text-[#6B5E52]">
                  请前往管理后台添加分集并绑定本地视频
                </p>
                <Link href="/settings" className="k-btn k-btn-primary mt-6">
                  🔒 前往家长中心
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
