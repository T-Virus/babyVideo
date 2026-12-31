"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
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
import {
  fmtLong,
  kidCat,
  kidCatOfCollection,
  paceText,
  type KidCategory,
} from "@/lib/kid-theme";
import type { Episode } from "@/lib/data";
import KidStage, { kidToast } from "@/components/kid-proto/stage";
import { ART } from "@/components/kid-proto/assets";
import {
  EpisodeSheet,
  fmtDur,
  PLAY_SVG,
  STAR_OFF,
  STAR_ON,
  SubTop,
} from "@/components/kid-proto/ui";

/**
 * 合集详情（100% 还原 prototype/index.html 的 collection 屏）：
 * 左栏：大封面 + 角标 + 介绍 + 信息胶囊 + 唯一 CTA + 上次看到哪；
 * 右栏：2×2 快捷分集卡 + 看更多故事（抽屉选集）+ 提示。
 * 续播、收藏、分段与每日锁定逻辑沿用现有实现。
 */
function KidCollectionStage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    collections,
    episodes,
    episodesOf,
    totalDurationOf,
    favorites,
    toggleFavorite,
  } = useContent();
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

  const [resume, setResume] = useState<ResumeTarget | null>(null);
  const [progressReady, setProgressReady] = useState(false);
  const [activeRange, setActiveRangeState] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  const eps = useMemo(() => episodesOf(params.id), [episodesOf, params.id]);
  const ranges = useMemo(() => episodeRanges(eps), [eps]);

  const lastPlayed = useMemo(
    () => (progressReady && collection ? lastPlayedEpisode(collection.id, eps) : null),
    [collection, eps, progressReady]
  );
  const resumeEp = resume
    ? eps.find((e) => e.id === resume.episodeId && e.file && e.playable)
    : null;

  useEffect(() => {
    setSheetOpen(false);
  }, [params.id]);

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
      blockExternalLinks,
    };
    const candidates = episodes.filter(
      (e) =>
        e.collectionId === collection.id && evaluate(e, collection, ctx) !== "NotVisible"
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
    blockExternalLinks,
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

  // 合集不存在 / 当前不可见：给出与原型同款的空状态卡
  if (!collection || !visibleCollection(collection, gateCtx)) {
    const missing = !collection;
    return (
      <KidStage>
        <section className="screen sub-screen is-active">
          <SubTop
            eyebrow="合集详情"
            title={missing ? "找不到这个合集" : "这个合集暂时不能看"}
          />
          <div className="paper-panel cat-panel">
            <div className="cat-empty">
              <div className="state-art">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ART("star")}
                  alt=""
                  style={{ width: 132, height: 132, borderRadius: 36, objectFit: "cover" }}
                />
              </div>
              <h2>{missing ? "这个合集不见了" : "现在还不能看哦"}</h2>
              <p>
                {missing
                  ? "可能已被删除或链接有误，回到首页挑一个别的故事吧。"
                  : "请家长在设置里看看生日与慢节奏选项，或者回首页挑一个故事。"}
              </p>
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

  const meta: KidCategory = kidCatOfCollection(collection.cat);
  const isFav = favorites.includes(collection.id);
  const totalSec = totalDurationOf(collection.id);
  const desc = collection.desc || "适合宝宝的动画合集";

  const resumePos =
    resumeEp && resume && resume.episodeId === resumeEp.id ? resume.posSec : 0;
  const canResume = Boolean(resumeEp) && resumePos >= RESUME_MIN_SEC;
  const ctaLabel = canResume ? "继续看" : "开始看";
  const targetEp: Episode | undefined =
    resumeEp ?? eps.find((e) => e.file && e.playable) ?? eps[0];

  const canPlayEp = (id: string) => {
    const ep = eps.find((e) => e.id === id);
    return Boolean(
      ep && ep.file && ep.playable && evaluate(ep, collection, gateCtx) !== "NotVisible"
    );
  };
  const quickEps = eps.slice(0, 4);

  const resumeNote = lastPlayed
    ? `上次看到第 ${lastPlayed.no} 集${
        lastPlayed.posSec > 0 ? ` · ${fmtDur(lastPlayed.posSec)}` : ""
      }`
    : eps.length > 0
      ? `共 ${eps.length} 集，点一下就开始`
      : "";

  const play = (ep: Episode | undefined) => {
    if (!ep) return;
    if (!canPlayEp(ep.id)) {
      kidToast("这一集暂时还不能看");
      return;
    }
    router.push(`/player/${encodeURIComponent(ep.id)}`);
  };

  return (
    <KidStage>
      <section className="screen sub-screen is-active">
        <SubTop
          eyebrow={`${meta.name} · 故事时间`}
          title={collection.title}
          right={
            <button
              type="button"
              className={`round-btn fav-round ${isFav ? "is-on" : ""}`}
              aria-label={isFav ? "取消收藏" : "收藏故事"}
              aria-pressed={isFav}
              onClick={() => {
                void toggleFavorite(collection.id);
                kidToast(isFav ? "已取消收藏" : "已收藏到「我的收藏」");
              }}
            >
              {isFav ? STAR_ON : STAR_OFF}
            </button>
          }
        />
        <div className="paper-panel col-panel">
          <div className="col-left">
            <div className="col-hero">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ART(meta.art)} alt={collection.title} />
              <span className="col-hero-badge">
                共 {eps.length} 集 · {paceText(collection.pace)}
              </span>
            </div>
            <p className="col-desc" title={desc}>
              {desc}
            </p>
            <div className="meta-pills">
              {[meta.name, `共 ${eps.length} 集`, fmtLong(totalSec)].map((t) => (
                <span key={t} className="meta-pill">
                  {t}
                </span>
              ))}
            </div>
            <button
              type="button"
              className="cta-btn block"
              disabled={!targetEp}
              aria-label={`${ctaLabel} ${collection.title}`}
              onClick={() => play(targetEp)}
            >
              <span className="cta-ico" aria-hidden="true">
                {PLAY_SVG}
              </span>
              <span>{targetEp ? ctaLabel : "暂时不能看"}</span>
            </button>
            <div className="resume-note">{resumeNote}</div>
          </div>

          <div className="col-right">
            <div className="sec-head">
              <h3>也可以挑一个故事</h3>
              <span>点图片就能看</span>
            </div>
            <div className="col-list">
              <div className="quick-grid">
                {quickEps.map((ep) => {
                  const p = getWatchProgress(ep.id);
                  let flag = "";
                  if (lastPlayed && lastPlayed.episodeId === ep.id) flag = "上次看到";
                  else if (progressReady && isProgressCompleted(p)) flag = "已看完";
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      className="quick-card"
                      aria-label={`第 ${ep.no} 集 ${ep.title}`}
                      onClick={() => play(ep)}
                    >
                      <span className="quick-art">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={ART(meta.art)} alt="" />
                        <span className="quick-no">第 {ep.no} 集</span>
                        {flag && <span className="quick-state">{flag}</span>}
                      </span>
                      <strong>{ep.title}</strong>
                      <small>{fmtDur(ep.duration)}</small>
                    </button>
                  );
                })}
              </div>
              <button type="button" className="more-btn" onClick={() => setSheetOpen(true)}>
                <span>看更多故事（共 {eps.length} 集）</span>
                <span className="more-arrow">↓</span>
              </button>
              <p className="col-tip">每个故事都按宝宝的年龄和节奏挑选过</p>
            </div>
          </div>
        </div>

        {sheetOpen && (
          <EpisodeSheet
            art={meta.art}
            episodes={eps}
            mode="collection"
            currentEpId={lastPlayed?.episodeId ?? resumeEp?.id ?? null}
            initialTab={Math.min(activeRange, ranges.length)}
            onClose={() => setSheetOpen(false)}
            onPick={(ep) => {
              setSheetOpen(false);
              setActiveRange(params.id, activeRange);
              play(ep);
            }}
          />
        )}
      </section>
    </KidStage>
  );
}

/** 合集详情入口：所有尺寸共用同一套原型界面，由舞台响应式适配 */
export default function CollectionPage() {
  return <KidCollectionStage />;
}
