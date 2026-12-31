"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { coverOf, fmtDuration } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { useBaby } from "@/lib/baby-context";
import { apiJson, apiRequest } from "@/lib/client-api";
import {
  evaluate,
  episodeRanges,
  episodeRangeIndexOfNo,
  type GateContext,
  type GateResult,
} from "@/lib/core";
import { CleanEmbed } from "@/components/clean-embed";
import { SourceVideo } from "@/components/source-video";
import { Modal } from "@/components/modal";
import {
  IconBack,
  IconEpisodes,
  IconMore,
  IconPause,
  IconPlay,
  IconNext,
  IconPrev,
  IconRetry,
} from "@/components/PlayerIcons";
import { playbackPlan } from "@/lib/playback-source";
import {
  hasQuality,
  PLAYBACK_SPEEDS,
  selectQualityUrl,
  type PlaybackManifest,
} from "@/lib/playback-manifest";
import {
  getAutoNext,
  getPlayerQuality,
  getPlayerSpeed,
  getWatchProgress,
  isProgressCompleted,
  nextPlayableEpisode,
  saveWatchProgress,
  setAutoNext,
  setPlayerQuality,
  setPlayerSpeed,
  syncWatchProgress,
  RESUME_MIN_SEC,
} from "@/lib/watch-progress";

// 同一会话内缓存每集播放清单，切清晰度/返回合集不重复拉取 master
const manifestCache = new Map<string, PlaybackManifest>();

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
    blockExternalLinks,
    dailyLocked,
    remainDailySec,
    remainOnceSec,
    addUsage,
    syncUsage,
    resetSession,
  } = useBaby();

  const [playing, setPlaying] = useState(true);
  const [sec, setSec] = useState(0);
  const [nativeFs, setNativeFs] = useState(false);
  const [cssFs, setCssFs] = useState(true);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showEpisodes, setShowEpisodes] = useState(false);
  const [sheetRange, setSheetRange] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [mediaReady, setMediaReady] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [embedFallback, setEmbedFallback] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [serverGate, setServerGate] = useState<
    "checking" | "allow" | "daily" | "rest" | "invisible" | "fallback"
  >("checking");
  const [autoNext, setAutoNextState] = useState(true);
  const [manifest, setManifest] = useState<PlaybackManifest | null>(null);
  const [qualityId, setQualityId] = useState("auto");
  const [speed, setSpeed] = useState(1);
  const [showSettings, setShowSettings] = useState(false);
  const [moreExpanded, setMoreExpanded] = useState<"quality" | "speed" | "">("");
  const [seeking, setSeeking] = useState(false);
  const [resumeHint, setResumeHint] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const secRef = useRef(0);
  const lastPosRef = useRef(0);
  const usageAccRef = useRef(0);
  const seekingRef = useRef(false);
  const resumedRef = useRef("");
  const completedRef = useRef(false);
  const lastSaveRef = useRef(0);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelsOpenRef = useRef(false);
  panelsOpenRef.current = showSettings || showEpisodes;

  const isFullscreen = nativeFs || cssFs;
  // 与后台管理预览 / Android / HarmonyOS 共用同一套播放源与回退决策
  const plan = playbackPlan(episode);
  // 平台内嵌：只有 videoKind=embed 或原生代理与直连均失败且有内嵌回退地址时启用
  const externalEmbed = Boolean(
    plan.embedUrl && (plan.initialEmbed || embedFallback)
  );
  const nativeSource = Boolean(plan.src && !externalEmbed);
  const duration =
    nativeSource && mediaDuration > 0
      ? Math.round(mediaDuration)
      : episode?.duration ?? 0;
  const eps = collection ? episodesOf(collection.id) : [];
  const sheetRanges = episodeRanges(eps);
  const nextEp = episode ? nextPlayableEpisode(eps, episode.id) : null;
  const orderedPlayable = eps.filter((e) => e.file && e.playable).sort((a, b) => a.no - b.no);
  const currentIdx = orderedPlayable.findIndex((e) => e.id === episode?.id);
  const prevEp = currentIdx > 0 ? orderedPlayable[currentIdx - 1] : null;
  const activeSrc = selectQualityUrl(manifest, qualityId) || plan.src;
  const qualities = manifest?.sources[0]?.qualities ?? [];
  const canSeek = !externalEmbed && duration > 0;

  const showResumeHint = useCallback((text: string) => {
    setResumeHint(text);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setResumeHint(""), 2600);
  }, []);

  const persistProgress = useCallback(
    (posSec: number, durSec: number, completed = false) => {
      if (!episode?.id || !collection?.id) return;
      // 平台内嵌无法观测或控制播放位置：不记录中途位置，仅在播完时标记已看完
      if (externalEmbed && !completed) return;
      saveWatchProgress(episode.id, collection.id, posSec, durSec, completed);
    },
    [episode?.id, collection?.id, externalEmbed]
  );

  const handleAutoNext = useCallback(() => {
    if (!episode?.id || !collection?.id || completedRef.current) return;
    completedRef.current = true;
    // 无论后续是自动连播还是跳结束页，先把本集记为已看完
    persistProgress(duration, duration, true);
    if (dailyLocked || remainDailySec <= 0) {
      router.replace("/end?type=daily");
      return;
    }
    if (remainOnceSec <= 0) {
      router.replace("/end?type=rest");
      return;
    }
    // 闸门到点优先于自动连播；未到点且有下一集时自动切换并从头播放
    if (!autoNext || !nextEp || serverGate === "daily" || serverGate === "rest") {
      router.replace("/end?type=done");
      return;
    }
    router.replace(`/player/${nextEp.id}`);
  }, [
    episode?.id,
    collection?.id,
    dailyLocked,
    remainDailySec,
    remainOnceSec,
    autoNext,
    nextEp,
    serverGate,
    persistProgress,
    duration,
    router,
  ]);

  // 封面回退链：分集封面 → 合集封面 → 默认渐变
  const coverChain = Array.from(
    new Set([episode?.cover || "", collection?.cover || ""].filter(Boolean))
  );
  const [coverIdx, setCoverIdx] = useState(0);
  useEffect(() => setCoverIdx(0), [episode?.id, collection?.id]);
  const activeCover = coverChain[coverIdx] || "";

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
  const localGate: GateResult =
    episode && collection ? evaluate(episode, collection, gateCtx) : "NotVisible";
  // 起播前以服务端闸门为准；离线/网络异常时回退本地镜像，保证演示可用
  const gateResult: GateResult =
    serverGate === "checking"
      ? "NotVisible"
      : serverGate === "daily"
      ? "DailyLock"
      : serverGate === "rest"
      ? "OnceLimit"
      : serverGate === "invisible"
      ? "NotVisible"
      : localGate;

  // 起播前权威闸门复核：与 Android / Harmony 一致调用 /api/gate/evaluate
  useEffect(() => {
    if (!episode?.id) {
      setServerGate("fallback");
      return;
    }
    let cancelled = false;
    setServerGate("checking");
    apiRequest<{
      result: GateResult;
      context: { dailyUsedSec: number; dayKey: string };
    }>("/api/gate/evaluate", apiJson("POST", { episodeId: episode.id, sessionUsedSec: 0 }))
      .then((res) => {
        if (cancelled) return;
        syncUsage(res.context.dailyUsedSec, res.context.dayKey);
        setServerGate(
          res.result === "Allow"
            ? "allow"
            : res.result === "DailyLock"
            ? "daily"
            : res.result === "OnceLimit"
            ? "rest"
            : "invisible"
        );
      })
      .catch(() => {
        if (!cancelled) setServerGate("fallback");
      });
    return () => {
      cancelled = true;
    };
  }, [episode?.id, syncUsage]);

  // 服务端闸门判定每日 / 单次到点 → 结束页
  useEffect(() => {
    if (serverGate === "daily") router.replace("/end?type=daily");
    else if (serverGate === "rest") router.replace("/end?type=rest");
  }, [serverGate, router]);

  // 读取本机自动连播 / 清晰度 / 倍速偏好
  useEffect(() => {
    setAutoNextState(getAutoNext());
    setQualityId(getPlayerQuality());
    setSpeed(getPlayerSpeed());
    syncWatchProgress(true);
  }, []);

  // 加载统一播放源清单：与 Android / HarmonyOS 使用同一份清晰度表
  useEffect(() => {
    if (!episode?.id) {
      setManifest(null);
      return;
    }
    const cache = manifestCache.get(episode.id);
    if (cache) {
      setManifest(cache);
      setQualityId((prev) => (hasQuality(cache, prev) ? prev : "auto"));
      return;
    }
    let cancelled = false;
    apiRequest<PlaybackManifest>(`/api/video/manifest/${encodeURIComponent(episode.id)}`)
      .then((data) => {
        if (cancelled) return;
        manifestCache.set(episode.id, data);
        setManifest(data);
        setQualityId((prev) => (hasQuality(data, prev) ? prev : "auto"));
      })
      .catch(() => {
        if (!cancelled) setManifest(null);
      });
    return () => {
      cancelled = true;
    };
  }, [episode?.id]);

  // 进入播放页 / 切换分集：进度、单次计时清零，恢复本机上次观看位置
  useEffect(() => {
    const p = episode ? playbackPlan(episode) : null;
    const initialEmbed = Boolean(p && p.initialEmbed);
    // 平台内嵌无法定位到上次位置，跳过续播；其余（真实视频 / 封面动效模拟）恢复断点
    const saved =
      episode?.id && !initialEmbed ? getWatchProgress(episode.id) : null;
    const resumeSec =
      saved && !isProgressCompleted(saved) && saved.posSec >= RESUME_MIN_SEC
        ? saved.posSec
        : 0;
    resumedRef.current = "";
    completedRef.current = false;
    secRef.current = resumeSec;
    lastPosRef.current = resumeSec;
    usageAccRef.current = 0;
    lastSaveRef.current = 0;
    setSec(resumeSec);
    setMediaDuration(0);
    setMediaReady(false);
    setBuffering(false);
    setMediaError(false);
    setEmbedFallback(false);
    setShowSettings(false);
    setResumeHint("");
    // 平台内嵌需要一次点击才能带声音起播，初始显示播放按钮
    setPlaying(!(episode?.videoKind === "embed" && episode?.videoEmbed));
    // 无真实视频源的模拟播放在这里直接提示续播；真实视频等元数据就绪跳转后再提示
    if (resumeSec > 0 && p && !p.src) {
      showResumeHint(`已从上次位置 ${fmtDuration(resumeSec)} 继续`);
    }
    resetSession();
  }, [episode?.id, resetSession, showResumeHint]);

  // 切到后台或息屏：立即暂停、停表并保存观看位置，回前台不自动续播
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        videoRef.current?.pause();
        setPlaying(false);
        if (!completedRef.current) persistProgress(secRef.current, duration);
      }
    };
    const onPageHide = () => {
      if (!completedRef.current) persistProgress(secRef.current, duration);
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onPageHide);
      // 自动连播 / 播完后已写入「已看完」，清理时不能再写回未完成状态
      if (!completedRef.current) persistProgress(secRef.current, duration);
    };
  }, [persistProgress, duration]);

  // 拖动进度条：指针在进度条外松开也能可靠结束拖动（鼠标 / 触屏）
  useEffect(() => {
    if (!seeking) return;
    const end = () => {
      seekingRef.current = false;
      setSeeking(false);
      persistProgress(secRef.current, duration);
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [seeking, persistProgress, duration]);

  useEffect(
    () => () => {
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    []
  );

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
    hideTimer.current = setTimeout(() => {
      if (!panelsOpenRef.current) setControlsVisible(false);
    }, 3000);
  }, []);

  const retryVideo = useCallback(() => {
    // 重试前先保存当前位置，重载元数据后按断点续播跳回
    if (!completedRef.current) persistProgress(secRef.current, duration);
    resumedRef.current = "";
    setMediaError(false);
    setMediaReady(false);
    setBuffering(true);
    setPlaying(true);
    setReloadNonce((n) => n + 1);
    const v = videoRef.current;
    if (v) {
      const p = v.play();
      if (p) p.catch(() => {});
    }
    bumpControls();
  }, [bumpControls, persistProgress, duration]);

  const handleVideoError = useCallback(() => {
    if (plan.embedFallbackUrl) {
      // 服务端代理与客户端直连均失败时回退到平台纯净内嵌，仍只展示视频画面
      setEmbedFallback(true);
      setPlaying(false);
      setMediaReady(false);
      setBuffering(false);
      setMediaError(false);
    } else {
      setMediaError(true);
      setPlaying(false);
      setBuffering(false);
    }
  }, [plan.embedFallbackUrl]);

  const togglePlay = useCallback(() => {
    if (nativeSource) {
      if (mediaError) {
        retryVideo();
        return;
      }
      const v = videoRef.current;
      if (!v) return;
      if (v.paused || v.ended) {
        void v.play().catch(() => setPlaying(false));
      } else {
        v.pause();
      }
    } else {
      setPlaying((p) => !p);
    }
    bumpControls();
  }, [nativeSource, mediaError, retryVideo, bumpControls]);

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
    } catch {
      // 预览面板等 iframe 环境下若原生全屏被禁用，降级为铺满视口的沉浸全屏
      setCssFs(true);
    }
  }, []);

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

  const chooseQuality = useCallback(
    (id: string) => {
      if (id === qualityId) return;
      // 记录当前位置，清单重载后由 onLoadedMetadata 接续
      if (!completedRef.current && episode?.id) {
        resumedRef.current = `${episode.id}:switch`;
        persistProgress(secRef.current, duration);
      }
      setQualityId(id);
      setPlayerQuality(id);
      setShowSettings(false);
      bumpControls();
    },
    [qualityId, episode?.id, persistProgress, duration, bumpControls]
  );

  const chooseSpeed = useCallback(
    (v: number) => {
      setSpeed(v);
      setPlayerSpeed(v);
      if (videoRef.current) videoRef.current.playbackRate = v;
      bumpControls();
    },
    [bumpControls]
  );

  // 进入播放页默认即全屏：原生全屏被浏览器策略拒绝时，保持沉浸铺满视口的 CSS 全屏
  const enteredFsRef = useRef(false);
  useEffect(() => {
    if (enteredFsRef.current) return;
    enteredFsRef.current = true;
    setCssFs(true);
    void enterFullscreen();
  }, [enterFullscreen]);

  // 模拟播放（内置演示数据）：仅前台播放态且闸门放行时每秒累计观看时长
  // 用 secRef 读取最新进度，避免将 sec 纳入依赖导致每秒重建定时器
  useEffect(() => {
    // 拖动中 secRef 由进度条直接维护，避免旧的 sec 渲染值回写覆盖拖动目标
    if (!seekingRef.current) secRef.current = sec;
  }, [sec]);

  useEffect(() => {
    if (nativeSource || !playing || !episode?.file || gateResult !== "Allow") return;
    const id = setInterval(() => {
      // 时长未知（duration<=0）时仍须持续计入观看时长，由每日/单次上限兜底断播
      if (duration > 0 && secRef.current >= duration) return;
      const next = secRef.current + 1;
      secRef.current = next;
      setSec(next);
      addUsage(1);
      if (Date.now() - lastSaveRef.current >= 3000) {
        lastSaveRef.current = Date.now();
        persistProgress(next, duration);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [nativeSource, playing, episode?.file, gateResult, duration, addUsage, persistProgress]);

  // 真实视频播放：按 currentTime 真实推进累计观看时长
  // 仅当播放头正常前进（未暂停 / 缓冲 / 跳转）时计时，缓冲停顿不误扣时长
  useEffect(() => {
    if (!nativeSource || !episode?.id || gateResult !== "Allow") return;
    lastPosRef.current = videoRef.current?.currentTime ?? secRef.current;
    usageAccRef.current = 0;
    const id = setInterval(() => {
      const v = videoRef.current;
      if (!v) return;
      const pos = v.currentTime;
      const delta = pos - lastPosRef.current;
      lastPosRef.current = pos;
      const whole = Math.max(0, Math.floor(pos));
      if (!seekingRef.current) {
        secRef.current = whole;
        setSec((prev) => (prev === whole ? prev : whole));
      }
      if (v.paused || v.seeking || seekingRef.current || v.ended) return;
      if (!(delta > 0) || delta > 1.5) return;
      usageAccRef.current += delta;
      const use = Math.floor(usageAccRef.current);
      if (use >= 1) {
        usageAccRef.current -= use;
        addUsage(use);
      }
      if (Date.now() - lastSaveRef.current >= 3000) {
        lastSaveRef.current = Date.now();
        persistProgress(whole, duration);
      }
    }, 250);
    return () => {
      clearInterval(id);
      // 结束 / 切集 / 离开页面时结算不足 1 秒的尾数（四舍五入），避免每段少计近 1 秒
      const extra = Math.round(usageAccRef.current);
      usageAccRef.current = 0;
      if (extra > 0) addUsage(extra);
      if (!completedRef.current) persistProgress(secRef.current, duration);
    };
  }, [nativeSource, episode?.id, gateResult, addUsage, persistProgress, duration]);

  // 闸门到点：每日锁定 / 单次到点优先；模拟播放播完交给自动连播决策
  useEffect(() => {
    if (!episode?.file) return;
    if (dailyLocked || remainDailySec <= 0) {
      videoRef.current?.pause();
      router.replace("/end?type=daily");
    } else if (remainOnceSec <= 0) {
      videoRef.current?.pause();
      router.replace("/end?type=rest");
    } else if (!nativeSource && duration > 0 && sec >= duration) {
      handleAutoNext();
    }
  }, [
    episode?.file,
    dailyLocked,
    remainDailySec,
    remainOnceSec,
    duration,
    sec,
    nativeSource,
    router,
    handleAutoNext,
  ]);

  // 快捷键：空格 播放/暂停，F 全屏切换
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showEpisodes) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, toggleFullscreen, showEpisodes]);

  useEffect(() => () => exitFullscreen(), [exitFullscreen]);

  if (serverGate === "checking") {
    return (
      <main className="min-h-[100dvh] bg-[#141A21] text-white flex flex-col items-center justify-center gap-3">
        <span className="k-spinner" style={{ borderTopColor: "#2D8AE8" }} />
        <span className="text-[15px] font-semibold text-white/80">
          正在确认今天能不能看…
        </span>
      </main>
    );
  }

  if (gateResult === "DailyLock" || gateResult === "OnceLimit") return null;

  if (!episode || !collection) {
    return (
      <main className="min-h-[100dvh] bg-[#FFF9F0] flex items-center justify-center p-5">
        <div className="kid-card kid-card-lg w-full max-w-sm px-6 py-10 text-center animate-pop">
          <div className="mx-auto w-20 h-20 rounded-full bg-[#E6F2FF] flex items-center justify-center text-[38px]">
            😕
          </div>
          <p className="mt-4 text-[22px] font-bold text-[#263238]">找不到这一集</p>
          <p className="mt-2 text-[16px] text-[#52606D]">可能已被删除或链接有误</p>
          <Link href="/" className="k-btn k-btn-primary k-btn-block mt-6">
            返回首页
          </Link>
        </div>
      </main>
    );
  }

  if (gateResult === "NotVisible") {
    return (
      <main className="min-h-[100dvh] bg-[#FFF9F0] flex items-center justify-center p-5">
        <div className="kid-card kid-card-lg w-full max-w-sm px-6 py-10 text-center animate-pop">
          <div className="mx-auto w-20 h-20 rounded-full bg-[#E6F2FF] flex items-center justify-center text-[38px]">
            🔒
          </div>
          <h1 className="mt-4 text-[22px] font-bold text-[#263238]">这一集暂时不能看</h1>
          <p className="mt-2 text-[16px] text-[#52606D]">换个适合宝宝的动画吧</p>
          <Link
            href={`/collection/${collection.id}`}
            className="k-btn k-btn-primary k-btn-block mt-6"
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

  return (
    <div
      ref={containerRef}
      onMouseMove={() => isFullscreen && bumpControls()}
      onTouchStart={() => isFullscreen && bumpControls()}
      onClick={() => isFullscreen && bumpControls()}
      className={
        isFullscreen
          ? "kid-scroll fixed inset-0 w-full h-full overflow-hidden z-50 bg-black text-white select-none"
          : "kid-scroll w-full h-[100dvh] overflow-hidden bg-black text-white select-none"
      }
    >
      {/* 全屏舞台：画面直接铺满视口，竖屏视频等比居中，与黑底融为一体，无卡片边框 */}
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-black">
        <button
          onClick={() => {
            if (nativeSource && mediaError) retryVideo();
            else togglePlay();
          }}
          className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black"
          aria-label={nativeSource ? (playing ? "暂停" : "播放") : "播放或暂停"}
        >
          {externalEmbed ? (
            <CleanEmbed
              url={plan.embedUrl}
              platform={plan.embedPlatform}
              playing={playing}
              poster={activeCover || undefined}
              title={`第 ${episode.no} 集 · ${episode.title}`}
            />
          ) : nativeSource ? (
            <SourceVideo
              videoRef={videoRef}
              src={activeSrc}
              playbackRate={speed}
              // 服务端代理失败时（公网主机出口 IP 被上游 CDN 拒绝），由客户端直连 CORS 允许的 HLS 源
              fallbackSrc={plan.fallbackSrc || undefined}
              // HLS 流（含 videoKind=page 但解析出 .m3u8 的代理地址）自动启用 hls.js
              kind={plan.kind}
              autoPlay={playing}
              reloadKey={reloadNonce}
              controls={false}
              poster={activeCover || undefined}
              className="absolute inset-0 w-full h-full object-contain bg-black pointer-events-none"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                const d = v.duration;
                if (Number.isFinite(d) && d > 0) setMediaDuration(d);
                // 真实视频元数据就绪后跳到上次观看位置；切换清晰度重载时接续当前播放位置
                if (resumedRef.current !== episode.id) {
                  const switchingQuality = resumedRef.current === `${episode.id}:switch`;
                  resumedRef.current = episode.id;
                  const saved = getWatchProgress(episode.id);
                  const targetSec = switchingQuality
                    ? secRef.current
                    : saved && !isProgressCompleted(saved) && saved.posSec >= RESUME_MIN_SEC
                    ? saved.posSec
                    : 0;
                  if (targetSec > 0 && Number.isFinite(d) && d > 0) {
                    const target = Math.min(targetSec, Math.max(0, d - 2));
                    if (target > 0) {
                      v.currentTime = target;
                      lastPosRef.current = target;
                      secRef.current = Math.round(target);
                      setSec(Math.round(target));
                      if (!switchingQuality) {
                        showResumeHint(
                          `已从上次位置 ${fmtDuration(Math.round(target))} 继续`
                        );
                      }
                    }
                  }
                }
              }}
              onSeeking={(e) => {
                lastPosRef.current = e.currentTarget.currentTime;
              }}
              onSeeked={(e) => {
                lastPosRef.current = e.currentTarget.currentTime;
                persistProgress(e.currentTarget.currentTime, duration);
              }}
              onCanPlay={() => {
                setMediaReady(true);
                setBuffering(false);
              }}
              onPlaying={() => {
                setPlaying(true);
                setBuffering(false);
                setMediaReady(true);
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => {
                setPlaying(false);
                if (!completedRef.current) persistProgress(secRef.current, duration);
              }}
              onWaiting={() => setBuffering(true)}
              onError={handleVideoError}
              onFatalError={handleVideoError}
              onPlayBlocked={() => setPlaying(false)}
              onEnded={handleAutoNext}
            />
          ) : null}
          {!nativeSource &&
            !externalEmbed &&
            (activeCover ? (
              <img
                key={activeCover}
                src={activeCover}
                alt=""
                className="absolute inset-0 w-full h-full object-contain bg-black"
                onError={() => setCoverIdx((i) => Math.min(i + 1, coverChain.length))}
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
                      isFullscreen ? "text-[22vmin]" : "text-7xl sm:text-9xl"
                    } ${playing ? "animate-breathe" : "opacity-60"}`}
                  >
                    {spec.emoji}
                  </span>
                </div>
              </div>
            ))}

          {nativeSource && mediaError && (
            <span className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-3 text-white px-6 text-center">
              <IconRetry className="w-12 h-12 text-white/70" />
              <span className="font-bold text-[19px]">视频加载失败</span>
              <span className="text-[14px] text-white/65 font-medium">
                点击画面重试
              </span>
            </span>
          )}

          {nativeSource && !mediaError && !mediaReady && playing && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white pointer-events-none">
              <span className="k-spinner" style={{ borderTopColor: "#2D8AE8" }} />
              <span className="text-[14px] font-semibold text-white/75">
                视频加载中…
              </span>
            </span>
          )}

          {nativeSource && !mediaError && mediaReady && buffering && playing && (
            <span className="absolute bottom-28 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-black/65 text-white text-[13px] font-semibold pointer-events-none flex items-center gap-2">
              <span className="k-spinner !w-4 !h-4 !border-2" />
              缓冲中…
            </span>
          )}

          {!mediaError && !playing && (
            <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="k-icon-48 bg-black/45 backdrop-blur-sm border border-white/25 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
                <IconPlay className="w-5 h-5 ml-0.5" />
              </span>
            </span>
          )}
        </button>
      </div>

      {/* 顶部控制层：透明渐变悬浮，3 秒后自动隐藏 */}
      <div
        className="absolute top-0 left-0 right-0 z-20 h-[88px] px-4 flex items-center gap-3 bg-gradient-to-b from-black/80 via-black/35 to-transparent transition-opacity duration-300"
        style={{
          opacity: showControls ? 1 : 0,
          pointerEvents: showControls ? "auto" : "none",
        }}
      >
        <Link
          href={`/collection/${collection.id}`}
          className="k-icon-48 bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white"
          aria-label="返回合集"
        >
          <IconBack className="w-5 h-5" />
        </Link>
        <div className="flex-1 min-w-0">
          <div className="text-[12px] text-white/65 truncate font-medium">
            {collection.title}
          </div>
          <h1 className="text-[16px] font-bold truncate text-white leading-tight mt-0.5">
            第 {episode.no} 集
          </h1>
        </div>
      </div>

      {/* 底部控制层：全宽细进度条 + 左右分布统一 48×48 圆形图标按钮 */}
      <div
        className="absolute bottom-0 left-0 right-0 z-20 px-4 pt-14 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/90 via-black/55 to-transparent transition-opacity duration-300"
        style={{
          opacity: showControls ? 1 : 0,
          pointerEvents: showControls ? "auto" : "none",
        }}
      >
        {/* 纯图标进度条：全宽细轨，不展示时间数字，小朋友只需看进度 */}
        <div className="w-full">
          {canSeek ? (
            <input
              type="range"
              min={0}
              max={duration}
              step={1}
              value={Math.min(sec, duration)}
              aria-label="拖动播放进度"
              className="k-seek w-full"
              style={{ "--seek-pct": `${pct}%` } as React.CSSProperties}
              onPointerDown={(e) => {
                seekingRef.current = true;
                setSeeking(true);
                try {
                  // 捕获指针，保证拖出进度条外松开时事件仍回到输入框
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  /* 不支持指针捕获时由 window 监听兜底 */
                }
                bumpControls();
              }}
              onBlur={() => {
                seekingRef.current = false;
                setSeeking(false);
              }}
              onChange={(e) => {
                const target = Math.max(0, Math.min(duration, Number(e.target.value)));
                secRef.current = target;
                lastPosRef.current = target;
                setSec(target);
                const v = videoRef.current;
                if (nativeSource && v) {
                  try {
                    v.currentTime = target;
                  } catch {
                    /* ignore */
                  }
                }
                persistProgress(target, duration);
                bumpControls();
              }}
            />
          ) : (
            <div className="h-1 rounded-full bg-white/25 overflow-hidden my-3">
              <div
                className="h-full bg-[#2D8AE8] rounded-full transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>

        {/* 常用按钮固定 48×48，横竖屏均为「播放控制 | 分集与更多」两组，非常用功能收进「更多」点选列表 */}
        <div className="flex items-center justify-between gap-2 mt-1.5">
          <div className="flex items-center gap-2.5">
            {prevEp && (
              <button
                onClick={() => router.push(`/player/${prevEp.id}`)}
                className="k-icon-48 bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white"
                aria-label="上一集"
              >
                <IconPrev className="w-5 h-5" />
              </button>
            )}
            <button
              onClick={togglePlay}
              className="k-icon-48 bg-[#2D8AE8] hover:bg-[#1F6CC9] text-white shadow-[0_6px_20px_rgba(45,138,232,0.35)]"
              aria-label={mediaError ? "重试播放" : playing ? "暂停" : "继续播放"}
            >
              {mediaError ? <IconRetry className="w-5 h-5" /> : playing ? <IconPause className="w-5 h-5" /> : <IconPlay className="w-5 h-5 ml-0.5" />}
            </button>
            {nextEp && (
              <button
                onClick={() => router.push(`/player/${nextEp.id}`)}
                className="k-icon-48 bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white"
                aria-label="下一集"
              >
                <IconNext className="w-5 h-5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                setSheetRange(
                  episode ? episodeRangeIndexOfNo(sheetRanges, episode.no) : 0
                );
                setShowEpisodes(true);
              }}
              className="k-icon-48 bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white"
              aria-label="分集"
            >
              <IconEpisodes className="w-5 h-5" />
            </button>
            <button
              onClick={() => {
                setShowSettings((v) => !v);
                setMoreExpanded("");
                bumpControls();
              }}
              className="k-icon-48 bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white"
              aria-label="更多播放设置"
              aria-expanded={showSettings}
            >
              <IconMore className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* 非常用功能合并点选列表：自动连播 / 清晰度 / 播放速度 / 观看时长 / 全屏 */}
      {showSettings && showControls && (
        <div
          className="absolute right-4 bottom-28 z-30 w-[min(300px,calc(100vw-32px))] rounded-[20px] bg-black/85 backdrop-blur-md border border-white/15 p-3 text-white shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-[16px] font-bold">播放设置</span>
            <button
              onClick={() => {
                setShowSettings(false);
                setMoreExpanded("");
                bumpControls();
              }}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-[14px] font-bold"
              aria-label="关闭更多设置"
            >
              ✕
            </button>
          </div>
          <button
            onClick={() => {
              const v = !autoNext;
              setAutoNextState(v);
              setAutoNext(v);
              bumpControls();
            }}
            className="w-full min-h-[48px] px-3 rounded-[12px] flex items-center justify-between gap-3 text-left hover:bg-white/10"
            aria-pressed={autoNext}
          >
            <span className="text-[15px] font-semibold">自动连播</span>
            <span className="text-[13px] font-medium text-[#7EC4FF]">
              {autoNext ? "已开启" : "已关闭"}
            </span>
          </button>
          <button
            onClick={() => setMoreExpanded((v) => (v === "quality" ? "" : "quality"))}
            className="w-full min-h-[48px] px-3 rounded-[12px] flex items-center justify-between gap-3 text-left hover:bg-white/10"
            aria-expanded={moreExpanded === "quality"}
          >
            <span className="text-[15px] font-semibold">清晰度</span>
            <span className="text-[13px] font-medium text-white/60">
              {qualities.find((q) => q.id === qualityId)?.label ?? "自动"}
            </span>
          </button>
          {moreExpanded === "quality" && (
            <div className="flex flex-wrap gap-2 px-2 pb-2">
              {qualities.length > 0 ? (
                qualities.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => chooseQuality(q.id)}
                    className={`px-3 h-9 rounded-[12px] text-[14px] font-semibold transition-colors ${
                      qualityId === q.id
                        ? "bg-[#2D8AE8] text-white"
                        : "bg-white/15 text-white/85 hover:bg-white/25"
                    }`}
                    aria-pressed={qualityId === q.id}
                  >
                    {q.label}
                  </button>
                ))
              ) : (
                <span className="text-[14px] text-white/70">自动</span>
              )}
            </div>
          )}
          {manifest?.supportsSpeed !== false && (
            <>
              <button
                onClick={() => setMoreExpanded((v) => (v === "speed" ? "" : "speed"))}
                className="w-full min-h-[48px] px-3 rounded-[12px] flex items-center justify-between gap-3 text-left hover:bg-white/10"
                aria-expanded={moreExpanded === "speed"}
              >
                <span className="text-[15px] font-semibold">播放速度</span>
                <span className="text-[13px] font-medium text-white/60">{speed}x</span>
              </button>
              {moreExpanded === "speed" && (
                <div className="flex flex-wrap gap-2 px-2 pb-2">
                  {PLAYBACK_SPEEDS.map((v) => (
                    <button
                      key={v}
                      onClick={() => chooseSpeed(v)}
                      className={`px-3 h-9 rounded-[12px] text-[14px] font-semibold transition-colors ${
                        speed === v
                          ? "bg-[#2D8AE8] text-white"
                          : "bg-white/15 text-white/85 hover:bg-white/25"
                      }`}
                      aria-pressed={speed === v}
                    >
                      {v}x
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <button
            onClick={() =>
              showResumeHint(
                `单次还能看 ${Math.ceil(remainOnceSec / 60)} 分钟\n今日剩余 ${Math.ceil(remainDailySec / 60)} 分钟`
              )
            }
            className="w-full min-h-[48px] px-3 rounded-[12px] flex items-center justify-between gap-3 text-left hover:bg-white/10"
          >
            <span className="text-[15px] font-semibold">观看时长</span>
            <span className="text-[13px] font-medium text-white/60">
              单次 {Math.ceil(remainOnceSec / 60)} 分 · 今日 {Math.ceil(remainDailySec / 60)} 分
            </span>
          </button>
          <button
            onClick={toggleFullscreen}
            className="w-full min-h-[48px] px-3 rounded-[12px] flex items-center justify-between gap-3 text-left hover:bg-white/10"
          >
            <span className="text-[15px] font-semibold">全屏播放</span>
            <span className="text-[13px] font-medium text-[#7EC4FF]">
              {isFullscreen ? "退出全屏" : "进入全屏"}
            </span>
          </button>
        </div>
      )}

      {resumeHint && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-5 py-3 rounded-[18px] bg-black/75 text-white text-[15px] font-semibold shadow-lg text-center whitespace-pre-line leading-relaxed">
          {resumeHint}
        </div>
      )}

      {/* 选集弹出框：统一弹窗封装，仅按钮关闭 */}
      {showEpisodes && (
        <Modal
          size="xl"
          align="bottom"
          zIndex={60}
          backdrop="bg-black/65 backdrop-blur-[2px]"
          textClassName="text-[#263238]"
          panelClassName="rounded-t-[28px] sm:rounded-[28px] max-h-[85dvh] shadow-[0_16px_40px_rgba(38,50,56,0.16)]"
          contentClassName="flex flex-col flex-1 min-h-0 overflow-hidden"
          hideHeader
          ariaLabel="分集"
          onClose={() => setShowEpisodes(false)}
        >
            {/* 顶部拖动条（窄屏） */}
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="w-12 h-1.5 rounded-full bg-[#E9E2D6]" />
            </div>

            {/* 固定标题栏：分集 + 总集数，关闭按钮统一 48×48 */}
            <div className="shrink-0 px-4 sm:px-6 py-3.5 flex items-center gap-3">
              <div className="flex-1 min-w-0 flex items-baseline justify-between gap-2">
                <h3 className="text-[20px] font-bold text-[#263238] leading-tight">分集</h3>
                <span className="text-[14px] text-[#52606D] font-semibold">
                  共 {eps.length} 集
                </span>
              </div>
              <button
                onClick={() => setShowEpisodes(false)}
                className="k-icon-48 bg-[#E6F2FF] text-[#52606D] hover:bg-[#E6F2FF] text-lg"
                aria-label="关闭分集"
              >
                ✕
              </button>
            </div>
            <div className="shrink-0 px-4 sm:px-6 pb-2 text-[14px] text-[#647283] font-semibold truncate">
              {collection.title}
            </div>

            {/* 1~10、11~20…… 分段 Tab + 当前段数字方块，与合集页统一 */}
            {eps.length > 0 && (
              <div className="shrink-0 px-4 sm:px-6 pb-2">
                <div className="kid-ep-tabs">
                  {sheetRanges.map((r, idx) => (
                    <button
                      key={r.label}
                      type="button"
                      onClick={() => setSheetRange(idx)}
                      aria-pressed={idx === sheetRange}
                      className={`kid-ep-tab ${
                        idx === sheetRange
                          ? "bg-[#2D8AE8] text-white shadow-[0_6px_16px_rgba(45,138,232,0.28)]"
                          : "bg-white text-[#1F6CC9] border-[#D3E8FF] shadow-[0_2px_10px_rgba(38,50,56,0.06)] hover:bg-[#E6F2FF]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-6 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {eps.length > 0 ? (
                <div className="kid-ep-grid">
                  {(sheetRanges[Math.min(sheetRange, Math.max(0, sheetRanges.length - 1))]?.items ?? []).map((e) => {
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
                        aria-label={`第 ${e.no} 集${current ? "，播放中" : ""}`}
                        aria-current={current ? "true" : undefined}
                        className={`kid-ep-cell ${
                          current
                            ? "bg-[#2D8AE8] text-white border-[#1F6CC9] shadow-[0_6px_16px_rgba(45,138,232,0.35)]"
                            : canPlay
                            ? "bg-[#E6F2FF] text-[#1F6CC9] border-[#D3E8FF] hover:bg-[#D3E8FF]"
                            : "bg-[#E6F2FF] text-[#647283] border-[#E8E4DC] opacity-70 cursor-not-allowed"
                        }`}
                      >
                        <span className="kid-ep-no">{String(e.no).padStart(2, "0")}</span>
                        {current && (
                          <span className="absolute bottom-1.5 w-1.5 h-1.5 rounded-full bg-white animate-breathe" />
                        )}
                        {!canPlay && (
                          <span className="absolute top-1 right-1 text-[10px] leading-none">🔒</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-10">
                  <div className="mx-auto w-20 h-20 rounded-full bg-[#E6F2FF] flex items-center justify-center text-[36px]">
                    📼
                  </div>
                  <p className="mt-4 text-[18px] font-semibold text-[#263238]">
                    这个合集还没有分集
                  </p>
                  <p className="mt-1 text-[15px] text-[#52606D]">
                    请前往管理后台添加分集并绑定本地视频
                  </p>
                </div>
              )}
              <p className="text-center text-[14px] text-[#647283] mt-4 font-semibold">
                点击数字立即切换 · {autoNext ? "播完自动下一集" : "自动下一集已关闭"}
              </p>
            </div>
        </Modal>
      )}
    </div>
  );
}
