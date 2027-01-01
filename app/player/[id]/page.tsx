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
import KidStage from "@/components/kid-proto/stage";
import { EpisodeSheet, PLAY_SVG, STATE_ART_ERROR, SubTop } from "@/components/kid-proto/ui";
import { kidCatOfCollection } from "@/lib/kid-theme";
import {
  IconBack,
  IconEpisodes,
  IconPause,
  IconPlay,
  IconNext,
  IconPrev,
  IconRetry,
} from "@/components/PlayerIcons";
import { playbackPlan } from "@/lib/playback-source";
import {
  hasQuality,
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
  syncWatchProgress,
  RESUME_MIN_SEC,
} from "@/lib/watch-progress";

// 同一会话内缓存每集播放清单，切清晰度/返回合集不重复拉取 master
const manifestCache = new Map<string, PlaybackManifest>();

/** 播放时间展示：mm:ss */
function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(
    2,
    "0"
  )}`;
}

/**
 * 手机 / 平板横屏播放模式：铺满全屏 + 横屏底部控制栏 + 右侧选集抽屉。
 * 与 app/kid-proto.css 中横屏播放页的媒体查询保持完全一致。
 */
const LANDSCAPE_PLAYER_QUERY =
  "(orientation: landscape) and (max-width: 1200px), " +
  "(orientation: landscape) and (max-height: 600px), " +
  "(orientation: landscape) and (pointer: coarse)";

function useLandscapePlayer(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(LANDSCAPE_PLAYER_QUERY);
    const sync = () => setOn(mq.matches);
    sync();
    if (typeof mq.addEventListener === "function") mq.addEventListener("change", sync);
    else mq.addListener(sync);
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);
    return () => {
      if (typeof mq.removeEventListener === "function") mq.removeEventListener("change", sync);
      else mq.removeListener(sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
    };
  }, []);
  return on;
}

export default function PlayerPage() {
  const params = useParams<{ id: string }>();
  const landscapePlayer = useLandscapePlayer();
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
  const [resumeHint, setResumeHint] = useState("");
  const containerRef = useRef<HTMLElement>(null);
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
  panelsOpenRef.current = showEpisodes;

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
    bumpControls();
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
      <KidStage>
        <section className="screen sub-screen is-active">
          <div className="sub-sky" aria-hidden="true">
            <span className="sun-glow" />
          </div>
          <div className="cat-empty" style={{ position: "absolute", inset: 0 }}>
            <h2>正在确认今天能不能看…</h2>
          </div>
        </section>
      </KidStage>
    );
  }

  if (gateResult === "DailyLock" || gateResult === "OnceLimit") return null;

  if (!episode || !collection) {
    return (
      <KidStage>
        <section className="screen sub-screen is-active">
          <SubTop eyebrow="播放" title="找不到这一集" />
          <div className="paper-panel cat-panel">
            <div className="cat-empty">
              <div className="state-art">{STATE_ART_ERROR}</div>
              <h2>找不到这一集</h2>
              <p>可能已被删除或链接有误</p>
              <Link className="cta-btn" href="/">
                <span className="cta-ico">{PLAY_SVG}</span>
                返回首页
              </Link>
            </div>
          </div>
        </section>
      </KidStage>
    );
  }

  if (gateResult === "NotVisible") {
    return (
      <KidStage>
        <section className="screen sub-screen is-active">
          <SubTop eyebrow="播放" title="这一集暂时不能看" />
          <div className="paper-panel cat-panel">
            <div className="cat-empty">
              <div className="state-art">{STATE_ART_ERROR}</div>
              <h2>现在还不能看哦</h2>
              <p>换个适合宝宝的动画吧，或请家长在设置里看看生日与慢节奏选项。</p>
              <div className="state-actions" style={{ marginTop: 0 }}>
                <Link className="cta-btn" href={`/collection/${encodeURIComponent(collection.id)}`}>
                  <span className="cta-ico">{PLAY_SVG}</span>
                  返回合集
                </Link>
                <Link className="state-btn ghost" href="/">
                  返回首页
                </Link>
              </div>
            </div>
          </div>
        </section>
      </KidStage>
    );
  }

  const spec = coverOf(collection, episode);
  const pct = duration > 0 ? Math.min(100, (sec / duration) * 100) : 0;
  const showControls = controlsVisible;
  const ctrlStyle = {
    opacity: showControls ? 1 : 0,
    pointerEvents: showControls ? ("auto" as const) : ("none" as const),
  };

  const remainLabel =
    remainDailySec > 0
      ? `今日还剩 ${Math.max(1, Math.ceil(remainDailySec / 60))} 分钟`
      : "今日时间已用完";

  return (
    <KidStage fullBleed>
      <section
        ref={containerRef}
        onMouseMove={() => bumpControls()}
        onTouchStart={() => bumpControls()}
        className={`screen player-screen is-active ${!playing || Boolean(mediaError) ? "is-paused" : ""} ${
          showControls ? "" : "controls-hidden"
        }`}
        aria-label="播放器"
      >
        <div
          className="player-backdrop"
          aria-hidden="true"
          style={
            activeCover
              ? { backgroundImage: `url(${activeCover})` }
              : { background: `linear-gradient(135deg, ${spec.from}, ${spec.to})` }
          }
        />

        <div
          className="player-surface"
          role="button"
          tabIndex={0}
          aria-label="播放画面，轻点显示或隐藏控制栏"
          onClick={() => {
            if (!controlsVisible) {
              bumpControls();
              return;
            }
            if (nativeSource && mediaError) retryVideo();
            else togglePlay();
          }}
        >
          <div className="player-viewport">
            <div className="video-scene">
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
              className="kp-video-fill"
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
                className="kp-video-fill"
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
                    <span className="absolute top-[14%] left-[14%] text-3xl opacity-60">
                      ✨
                    </span>
                    <span className="absolute bottom-[16%] right-[16%] text-3xl opacity-60">
                      ⭐
                    </span>
                    <span className="absolute top-[20%] right-[22%] text-2xl opacity-50">
                      ☁️
                    </span>
                  </>
                )}
                <div className="absolute inset-0 flex items-center justify-center">
                  <span
                    className={`${
                      isFullscreen ? "text-[22vmin]" : "text-7xl sm:text-9xl"
                    } ${playing ? "" : "opacity-60"}`}
                  >
                    {spec.emoji}
                  </span>
                </div>
              </div>
            ))}
            </div>
            <div className="video-vignette" />

            {nativeSource && mediaError && (
              <div className="pl-feedback">
                <IconRetry />
                <span className="fb-title">视频加载失败</span>
                <span className="fb-sub">点击画面重试</span>
              </div>
            )}

            {nativeSource && !mediaError && !mediaReady && playing && (
              <div className="pl-feedback">
                <span className="spinner" />
                <span className="fb-title">视频加载中…</span>
              </div>
            )}

            {nativeSource && !mediaError && mediaReady && buffering && playing && (
              <div className="pl-feedback" style={{ background: "transparent" }}>
                <span className="fb-buffer">
                  <span className="spinner sm" />
                  缓冲中…
                </span>
              </div>
            )}

            {!mediaError && !playing && (
              <div className="pl-paused" aria-hidden="true">
                <IconPlay />
              </div>
            )}

            {resumeHint && <div className="pl-resume-toast">{resumeHint}</div>}
          </div>
        </div>

        <div className="pl-top" style={ctrlStyle}>
          <Link
            href={`/collection/${encodeURIComponent(collection.id)}`}
            className="pl-round glass"
            aria-label="返回合集"
          >
            <IconBack />
          </Link>
          <div className="pl-title">
            <small>{collection.title}</small>
            <strong>
              第 {episode.no} 集 · {episode.title}
            </strong>
          </div>
          <div className="pl-top-right">
            <span className="pl-remain">{remainLabel}</span>
          </div>
        </div>

        <div className="pl-bottom" style={ctrlStyle}>
          <div className="pl-controls">
            <button
              type="button"
              disabled={!prevEp}
              onClick={() => prevEp && router.push(`/player/${prevEp.id}`)}
              className="pl-round"
              aria-label={prevEp ? `上一集：第 ${prevEp.no} 集` : "已经是第一集"}
            >
              <IconPrev />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              className="pl-main"
              aria-label={mediaError ? "重试播放" : playing ? "暂停" : "播放"}
            >
              {mediaError ? <IconRetry /> : playing ? <IconPause /> : <IconPlay className="ico-play" />}
            </button>
            <button
              type="button"
              disabled={!nextEp}
              onClick={() => nextEp && router.push(`/player/${nextEp.id}`)}
              className="pl-round"
              aria-label={nextEp ? `下一集：第 ${nextEp.no} 集` : "已经是最后一集"}
            >
              <IconNext />
            </button>
          </div>

          <div
            className="pl-progress"
            role="slider"
            aria-label="播放进度"
            aria-valuemin={0}
            aria-valuemax={duration > 0 ? duration : 0}
            aria-valuenow={Math.min(sec, duration)}
            aria-valuetext={`${fmtClock(sec)} / ${fmtClock(duration)}`}
            aria-disabled="true"
          >
            <div className="pl-progress-fill" style={{ width: `${pct}%` }} />
            <div className="pl-knob" style={{ left: `${pct}%` }} />
          </div>
          <div className="pl-times">
            <span>{fmtClock(sec)}</span>
            <span>{fmtClock(duration)}</span>
          </div>

          <button
            type="button"
            className="pl-pick"
            onClick={() => {
              bumpControls();
              setShowEpisodes(true);
            }}
            aria-label={`选集，共 ${eps.length} 集`}
          >
            <IconEpisodes />
            <span>选故事</span>
          </button>
        </div>

        <span className="pl-hint">轻点画面显示控制栏</span>

        {showEpisodes && (
          <EpisodeSheet
            art={(kidCatOfCollection(collection.cat) || { art: "star" }).art}
            collectionCover={collection.cover}
            episodes={eps}
            mode="player"
            variant={landscapePlayer ? "drawer" : "sheet"}
            currentEpId={episode.id}
            initialTab={sheetRanges.length > 0 ? episodeRangeIndexOfNo(sheetRanges, episode.no) + 1 : 0}
            onClose={() => {
              setShowEpisodes(false);
              bumpControls();
            }}
            onPick={(picked) => {
              if (picked.id !== episode.id) router.push(`/player/${picked.id}`);
              else setShowEpisodes(false);
            }}
          />
        )}
      </section>
    </KidStage>
  );
}
