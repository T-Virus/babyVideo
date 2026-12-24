"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { coverOf, fmtDuration, type Orientation } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { useBaby } from "@/lib/baby-context";
import { evaluate, type GateContext } from "@/lib/core";
import { Cover } from "@/components/Cover";

export default function PlayerPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { collections, episodes, episodesOf } = useContent();
  const episode = episodes.find((e) => e.id === params.id);
  const collection = collections.find((c) => c.id === episode?.collectionId);
  const {
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    sessionUsedSec,
    paceOnly,
    dailyLocked,
    remainDailySec,
    remainOnceSec,
    addUsage,
    resetSession,
  } = useBaby();

  const [playing, setPlaying] = useState(true);
  const [sec, setSec] = useState(0);
  const [nativeFs, setNativeFs] = useState(false);
  const [cssFs, setCssFs] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showEpisodes, setShowEpisodes] = useState(false);
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const secRef = useRef(0);

  const isFullscreen = nativeFs || cssFs;
  const duration = episode?.duration ?? 0;
  const eps = collection ? episodesOf(collection.id) : [];

  const gateCtx: GateContext = {
    age,
    zone,
    dailyUsedSec,
    sessionUsedSec,
    dailyLimitSec,
    onceLimitSec,
    dailyLocked,
    paceOnly,
  };
  const gateResult =
    episode && collection ? evaluate(episode, collection, gateCtx) : "NotVisible";

  // 进入播放页 / 切换分集：进度、单次计时清零，并按分集/合集方向初始化播放方向
  useEffect(() => {
    secRef.current = 0;
    setSec(0);
    setPlaying(true);
    setOrientation(
      episode?.orientation ?? collection?.orientation ?? "landscape"
    );
    resetSession();
  }, [episode?.id, episode?.orientation, collection?.orientation, resetSession]);

  // 切到后台或息屏：立即暂停并停表，回前台不自动续播
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // 同步浏览器全屏状态
  useEffect(() => {
    const sync = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      setNativeFs(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 3000);
  }, []);

  useEffect(() => {
    if (isFullscreen) {
      bumpControls();
    } else {
      setControlsVisible(true);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    }
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [isFullscreen, bumpControls]);

  const enterFullscreen = useCallback(async () => {
    const el = containerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> })
      | null;
    if (!el) return;
    try {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!req) throw new Error("Fullscreen API unavailable");
      await req.call(el);
      try {
        await (screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        })?.lock?.(orientation === "portrait" ? "portrait" : "landscape");
      } catch {
        /* 浏览器不支持横屏/竖屏锁定时保持当前方向 */
      }
    } catch {
      // 预览面板等 iframe 环境下若原生全屏被禁用，降级为铺满视口的沉浸全屏
      setCssFs(true);
    }
  }, [orientation]);

  const switchOrientation = useCallback(() => {
    setOrientation((o) => (o === "landscape" ? "portrait" : "landscape"));
  }, []);

  // 全屏中切换横竖屏时同步锁定屏幕方向
  useEffect(() => {
    if (!nativeFs) return;
    try {
      (screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      })
        ?.lock?.(orientation === "portrait" ? "portrait" : "landscape")
        ?.catch?.(() => {});
    } catch {
      /* ignore */
    }
  }, [orientation, nativeFs]);

  const exitFullscreen = useCallback(() => {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element;
        webkitExitFullscreen?: () => Promise<void>;
      };
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
        exit?.call(doc)?.catch?.(() => {});
      }
      (screen.orientation as ScreenOrientation & { unlock?: () => void })?.unlock?.();
    } catch {
      /* ignore */
    }
    setCssFs(false);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) exitFullscreen();
    else enterFullscreen();
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  // 模拟播放：仅前台播放态且闸门放行时每秒累计真实观看时长
  // 用 secRef 读取最新进度，避免将 sec 纳入依赖导致每秒重建定时器
  useEffect(() => {
    secRef.current = sec;
  }, [sec]);

  useEffect(() => {
    if (!playing || !episode?.file || gateResult !== "Allow") return;
    const id = setInterval(() => {
      if (secRef.current >= duration) return;
      setSec((s) => s + 1);
      addUsage(1);
    }, 1000);
    return () => clearInterval(id);
  }, [playing, episode?.file, gateResult, duration, addUsage]);

  // 闸门到点：每日锁定 / 单次到点 / 播完 → 结束页（不自动连播）
  useEffect(() => {
    if (!episode?.file) return;
    if (dailyLocked || remainDailySec <= 0) {
      router.replace("/end?type=daily");
    } else if (remainOnceSec <= 0) {
      router.replace("/end?type=rest");
    } else if (duration > 0 && sec >= duration) {
      router.replace("/end?type=done");
    }
  }, [episode?.file, dailyLocked, remainDailySec, remainOnceSec, duration, sec, router]);

  // 快捷键：空格 播放/暂停，F 全屏切换，R 横竖屏切换
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showEpisodes) return;
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying((p) => !p);
        bumpControls();
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      } else if (e.key === "r" || e.key === "R") {
        switchOrientation();
        bumpControls();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFullscreen, switchOrientation, bumpControls, showEpisodes]);

  // 选集抽屉：Esc 关闭
  useEffect(() => {
    if (!showEpisodes) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowEpisodes(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showEpisodes]);

  useEffect(() => () => exitFullscreen(), [exitFullscreen]);

  if (gateResult === "DailyLock" || gateResult === "OnceLimit") return null;

  if (!episode || !collection) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-3">😕</div>
          <p className="text-gray-500 mb-4">找不到这一集</p>
          <Link href="/" className="text-orange-500 font-bold">
            返回首页
          </Link>
        </div>
      </main>
    );
  }

  if (gateResult === "NotVisible") {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-[#221d33] text-white">
        <div className="text-center">
          <div className="text-7xl mb-4">🔒</div>
          <h1 className="text-2xl font-extrabold mb-2">这一集暂时不能看</h1>
          <p className="text-white/60 mb-6">换个适合宝宝的动画吧</p>
          <Link
            href={`/collection/${collection.id}`}
            className="inline-block px-6 py-3 rounded-2xl bg-orange-400 font-bold"
          >
            返回合集
          </Link>
        </div>
      </main>
    );
  }

  const spec = coverOf(collection, episode);
  const pct = duration > 0 ? Math.min(100, (sec / duration) * 100) : 0;
  const showControls = !isFullscreen || controlsVisible;
  const totalEpsSec = eps.reduce((s, e) => s + e.duration, 0);

  return (
    <div
      ref={containerRef}
      onMouseMove={() => isFullscreen && bumpControls()}
      onClick={() => isFullscreen && bumpControls()}
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-black flex flex-col select-none"
          : "min-h-screen bg-[#221d33] text-white flex flex-col select-none"
      }
    >
      {/* 顶部栏：全屏时悬浮渐变 */}
      <div
        className={
          isFullscreen
            ? "absolute top-0 left-0 right-0 z-20 px-3 sm:px-5 py-3 sm:py-4 flex items-center gap-2.5 sm:gap-3 bg-gradient-to-b from-black/70 to-transparent transition-opacity duration-300"
            : "flex items-center gap-2.5 sm:gap-3 px-3 sm:px-6 py-3 sm:py-4"
        }
        style={{
          opacity: showControls ? 1 : 0,
          pointerEvents: showControls ? "auto" : "none",
        }}
      >
        <Link
          href={`/collection/${collection.id}`}
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/15 flex items-center justify-center text-xl sm:text-2xl hover:bg-white/25 shrink-0"
          title="返回合集"
          aria-label="返回合集"
        >
          ←
        </Link>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] sm:text-sm text-white/50 truncate">
            {collection.title}
          </div>
          <h1 className="text-sm sm:text-xl font-extrabold truncate">
            第 {episode.no} 集 · {episode.title}
          </h1>
        </div>
        <span className="hidden md:inline-block px-3 py-1 rounded-full bg-white/10 text-sm text-white/70 font-bold shrink-0">
          {zone}档
        </span>
        <button
          onClick={() => {
            switchOrientation();
            bumpControls();
          }}
          className="px-2.5 sm:px-3 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-bold flex items-center gap-1 shrink-0"
          title={`当前${orientation === "landscape" ? "横屏" : "竖屏"}播放，点击切换 (R)`}
          aria-label="切换横屏或竖屏播放"
        >
          <span className="text-base leading-none">
            {orientation === "landscape" ? "▭" : "▯"}
          </span>
          <span>{orientation === "landscape" ? "横屏" : "竖屏"}</span>
        </button>
        <button
          onClick={toggleFullscreen}
          className="px-2.5 sm:px-3 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-bold flex items-center gap-1 shrink-0"
          title={isFullscreen ? "退出全屏 (F)" : "全屏播放 (F)"}
        >
          <span className="text-base leading-none">⛶</span>
          <span className="hidden sm:inline">
            {isFullscreen ? "退出全屏" : "全屏播放"}
          </span>
        </button>
      </div>

      {/* 视频画面：按横屏 16:9 / 竖屏 9:16 自适应，优先真实封面图 */}
      <div className="flex-1 min-h-0 flex items-center justify-center">
        <button
          onClick={() => {
            setPlaying((p) => !p);
            bumpControls();
          }}
          className={
            isFullscreen
              ? orientation === "portrait"
                ? "relative h-full aspect-[9/16] max-w-full flex items-center justify-center overflow-hidden"
                : "relative w-full h-full flex items-center justify-center overflow-hidden"
              : orientation === "portrait"
              ? "relative aspect-[9/16] h-[62vh] max-h-[620px] sm:h-[72vh] max-w-full rounded-2xl overflow-hidden flex items-center justify-center"
              : "relative w-full max-w-5xl aspect-video rounded-2xl sm:rounded-3xl overflow-hidden flex items-center justify-center"
          }
        >
          {spec.cover ? (
            <img
              src={spec.cover}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(135deg, ${spec.from}, ${spec.to})`,
              }}
            >
              <div className="absolute -left-10 -bottom-14 w-60 h-60 rounded-full bg-white/20" />
              <div className="absolute -right-10 -top-14 w-48 h-48 rounded-full bg-white/15" />
              {playing && (
                <>
                  <span className="absolute top-[14%] left-[14%] text-3xl opacity-60 animate-breathe">
                    ✨
                  </span>
                  <span className="absolute bottom-[16%] right-[16%] text-3xl opacity-60 animate-breathe">
                    ⭐
                  </span>
                  <span className="absolute top-[20%] right-[22%] text-2xl opacity-50 animate-breathe">
                    ☁️
                  </span>
                </>
              )}
              <div className="absolute inset-0 flex items-center justify-center">
                <span
                  className={`${
                    isFullscreen
                      ? "text-[22vmin]"
                      : orientation === "portrait"
                      ? "text-8xl sm:text-[10rem]"
                      : "text-7xl sm:text-9xl"
                  } ${playing ? "animate-breathe" : "opacity-60"}`}
                >
                  {spec.emoji}
                </span>
              </div>
            </div>
          )}
          {!playing && (
            <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-7xl">
              ▶️
            </span>
          )}
        </button>
      </div>

      {/* 控制栏：全屏时悬浮底部 */}
      <div
        className={
          isFullscreen
            ? "absolute bottom-0 left-0 right-0 z-20 px-3 sm:px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 pt-16 bg-gradient-to-t from-black/85 to-transparent transition-opacity duration-300"
            : "px-3 sm:px-6 pb-4 sm:pb-8 max-w-5xl mx-auto w-full"
        }
        style={{
          opacity: showControls ? 1 : 0,
          pointerEvents: showControls ? "auto" : "none",
        }}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 text-xs sm:text-base text-white/80 mb-3 sm:mb-4">
          <span className="font-bold">{fmtDuration(sec)}</span>
          <div className="flex-1 h-2 sm:h-2.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full bg-orange-400 rounded-full transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="font-bold">{fmtDuration(duration)}</span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => {
              setPlaying((p) => !p);
              bumpControls();
            }}
            className="flex-1 py-3.5 sm:py-4 rounded-2xl bg-white text-[#221d33] font-extrabold text-base sm:text-xl hover:bg-orange-50"
          >
            {playing ? "⏸ 暂停" : "▶ 继续播放"}
          </button>
          <button
            onClick={() => setShowEpisodes(true)}
            className="px-3.5 sm:px-5 py-3.5 sm:py-4 rounded-2xl bg-white/15 hover:bg-white/25 font-bold text-sm sm:text-lg whitespace-nowrap"
            title="选集"
          >
            📺 选集
          </button>
          <button
            onClick={toggleFullscreen}
            className="px-3.5 sm:px-5 py-3.5 sm:py-4 rounded-2xl bg-white/15 hover:bg-white/25 font-bold text-sm sm:text-lg whitespace-nowrap"
          >
            ⛶ <span className="hidden sm:inline">{isFullscreen ? "退出全屏" : "全屏"}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:gap-2 mt-3 sm:mt-4 text-[11px] sm:text-sm font-bold">
          <span className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-white/10">
            单次还能看 {Math.ceil(remainOnceSec / 60)} 分钟
          </span>
          <span className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-white/10">
            今日剩余 {Math.ceil(remainDailySec / 60)} 分钟
          </span>
        </div>
      </div>

      {/* 选集弹出框：显式深色文字，避免继承播放器 text-white */}
      {showEpisodes && (
        <div
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 text-[#3b2f2f]"
          onClick={() => setShowEpisodes(false)}
          role="dialog"
          aria-modal="true"
          aria-label="选集"
        >
          <div
            className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl border border-gray-100 flex flex-col max-h-[85vh] sm:max-h-[82vh] animate-sheet overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 顶部拖动条（手机端） */}
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="w-10 h-1 rounded-full bg-gray-200" />
            </div>

            {/* 固定标题栏 */}
            <div className="shrink-0 px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-100 flex items-center gap-3">
              <span className="w-10 h-10 rounded-2xl bg-orange-50 flex items-center justify-center text-xl shrink-0">
                📺
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[11px] text-gray-400 font-bold">选集</div>
                <h3 className="font-extrabold text-base sm:text-lg text-gray-800 truncate">
                  {collection.title}
                </h3>
                <div className="text-[11px] text-gray-400 font-bold mt-0.5">
                  共 {eps.length} 集 · 总时长 {fmtDuration(totalEpsSec)}
                </div>
              </div>
              <button
                onClick={() => setShowEpisodes(false)}
                className="w-10 h-10 rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200 text-lg font-bold shrink-0"
                aria-label="关闭选集"
              >
                ✕
              </button>
            </div>

            {/* 分集列表：窄屏单列、宽屏双列 */}
            <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-3 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4">
              {eps.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {eps.map((e) => {
                    const canPlay = Boolean(e.file && e.playable);
                    const current = e.id === episode.id;
                    return (
                      <button
                        key={e.id}
                        disabled={!canPlay}
                        onClick={() => {
                          setShowEpisodes(false);
                          if (!canPlay || current) return;
                          router.push(`/player/${e.id}`);
                        }}
                        className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border text-left transition ${
                          current
                            ? "bg-orange-50 border-orange-300"
                            : canPlay
                            ? "bg-white border-gray-100 hover:bg-orange-50/60 hover:border-orange-200"
                            : "bg-gray-50 border-gray-100 opacity-55"
                        }`}
                      >
                        <div className="w-24 sm:w-28 shrink-0 rounded-xl overflow-hidden">
                          <Cover
                            spec={coverOf(collection, e)}
                            emojiSize="text-2xl"
                            badge={`第 ${e.no} 集`}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-extrabold text-sm text-gray-800 leading-snug line-clamp-2">
                            {e.title}
                          </div>
                          <div className="text-xs text-gray-400 mt-1 flex flex-wrap items-center gap-1.5 font-bold">
                            <span>
                              {canPlay ? fmtDuration(e.duration) : "还没有内容"}
                            </span>
                            {canPlay && e.pace !== "正常" && (
                              <span className="text-blue-500">{e.pace}</span>
                            )}
                          </div>
                        </div>
                        {current ? (
                          <span className="shrink-0 flex items-center gap-1 text-orange-500 text-xs font-extrabold whitespace-nowrap">
                            <span className="w-2 h-2 rounded-full bg-orange-400 animate-breathe" />
                            正在播放
                          </span>
                        ) : canPlay ? (
                          <span className="w-9 h-9 rounded-full bg-orange-400 text-white flex items-center justify-center text-sm shrink-0">
                            ▶
                          </span>
                        ) : (
                          <span className="text-gray-400 text-lg shrink-0">🔒</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center text-gray-400 py-10">
                  <div className="text-4xl mb-2">📼</div>
                  <p className="text-sm font-bold">这个合集还没有分集</p>
                </div>
              )}
              <p className="text-center text-[11px] text-gray-400 mt-3 font-bold">
                点击分集立即切换 · 不会自动连播
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
