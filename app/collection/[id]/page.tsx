"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { useContent } from "@/lib/content-context";
import {
  visibleCollection,
  evaluate,
  episodeRanges,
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
import { fmtDur, PLAY_SVG, STAR_OFF, STAR_ON, SubTop } from "@/components/kid-proto/ui";

/**
 * 合集详情（100% 还原 prototype/index.html 的 collection 屏）：
 * 左栏：大封面 + 角标 + 介绍 + 信息胶囊 + 唯一 CTA + 上次看到哪；
 * 右栏：范围下拉（全部 / 各分集区间）+ 2 列分集卡滚动列表。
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
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const rangeWrapRef = useRef<HTMLSpanElement | null>(null);
  const rangeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [descOpen, setDescOpen] = useState(false);
  const [descClamped, setDescClamped] = useState<string | null>(null);
  const descRef = useRef<HTMLParagraphElement | null>(null);
  const descMeasureRef = useRef<HTMLDivElement | null>(null);
  const descText = collection?.desc || "适合宝宝的动画合集";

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
    setDescOpen(false);
    setRangeMenuOpen(false);
  }, [params.id]);

  // 自定义范围下拉：点击外部或按 Esc 关闭
  useEffect(() => {
    if (!rangeMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!rangeWrapRef.current?.contains(e.target as Node)) setRangeMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRangeMenuOpen(false);
        rangeBtnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [rangeMenuOpen]);

  // 简介超过两行才截断，并在「…」后内联「展开」；未超长时不显示按钮
  useEffect(() => {
    const el = descRef.current;
    const m = descMeasureRef.current;
    if (!el || !m) {
      setDescClamped(null);
      return;
    }
    const compute = () => {
      const cs = getComputedStyle(el);
      const lh = parseFloat(cs.lineHeight) || 0;
      if (!lh) return;
      const maxH = lh * 2 + 1;
      m.style.left = `${el.offsetLeft}px`;
      m.style.width = `${el.clientWidth}px`;
      const paint = (text: string, more: boolean) => {
        m.textContent = "";
        m.appendChild(document.createTextNode(more ? `${text}…` : text));
        if (more) {
          const b = document.createElement("span");
          b.className = "col-desc-more";
          b.textContent = "展开";
          m.appendChild(b);
        }
      };
      paint(descText, false);
      if (m.scrollHeight <= maxH) {
        setDescClamped(null);
        return;
      }
      const chars = Array.from(descText);
      let lo = 0;
      let hi = chars.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        paint(chars.slice(0, mid).join(""), true);
        if (m.scrollHeight <= maxH) lo = mid;
        else hi = mid - 1;
      }
      setDescClamped(chars.slice(0, lo).join(""));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    window.addEventListener("resize", compute);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", compute);
    };
  }, [descText, params.id, progressReady]);

  useEffect(() => {
    if (!progressReady) return;
    const saved = getActiveRange(params.id);
    // 默认展示「全部」，只有用户手动选过区间才恢复上次所选
    setActiveRangeState(saved !== null ? saved : 0);
  }, [params.id, progressReady]);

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
  const desc = descText;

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
  // 右栏列表：0 = 全部，1..N = 对应分集区间（区间可能因合集变更失效，这里兜底夹紧）
  const selRange = Math.min(Math.max(activeRange, 0), ranges.length);
  const listEps =
    selRange === 0 ? [...eps].sort((a, b) => a.no - b.no) : ranges[selRange - 1]?.items ?? [];
  const rangeOptions = [
    { value: 0, label: `全部（共 ${eps.length} 集）` },
    ...ranges.map((r, i) => ({ value: i + 1, label: `第 ${r.label} 集` })),
  ];
  const currentRangeLabel = (rangeOptions[selRange] ?? rangeOptions[0]).label;
  const pickRange = (v: number) => {
    setActiveRangeState(v);
    setActiveRange(params.id, v);
    setRangeMenuOpen(false);
    rangeBtnRef.current?.focus();
  };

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
    setActiveRange(params.id, selRange);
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
              <img src={collection.cover || ART(meta.art)} alt={collection.title} />
              <span className="col-hero-badge">
                共 {eps.length} 集 · {paceText(collection.pace)}
              </span>
            </div>
            <p
              ref={descRef}
              className={`col-desc${descOpen ? " is-open" : ""}`}
              title={desc}
            >
              {descOpen || descClamped === null ? desc : `${descClamped}…`}
              {descClamped !== null && (
                <button
                  type="button"
                  className="col-desc-more"
                  aria-expanded={descOpen}
                  onClick={() => setDescOpen((v) => !v)}
                >
                  {descOpen ? "收起" : "展开"}
                </button>
              )}
            </p>
            <div ref={descMeasureRef} className="col-desc col-desc-measure" aria-hidden="true" />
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
              <span className="cta-text">{targetEp ? resumeNote || ctaLabel : "暂时不能看"}</span>
            </button>
          </div>

          <div className="col-right">
            <div className="sec-head">
              <h3>也可以挑一个故事</h3>
              <span className="range-pick" ref={rangeWrapRef}>
                <button
                  ref={rangeBtnRef}
                  type="button"
                  className={`range-trigger${rangeMenuOpen ? " is-open" : ""}`}
                  aria-label={`选择要看的集数范围，当前：${currentRangeLabel}`}
                  aria-haspopup="listbox"
                  aria-expanded={rangeMenuOpen}
                  onClick={() => setRangeMenuOpen((v) => !v)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      setRangeMenuOpen(true);
                    }
                  }}
                >
                  <span className="range-trigger-text">{currentRangeLabel}</span>
                  <svg className="range-arrow" viewBox="0 0 14 9" aria-hidden="true">
                    <path
                      d="M2 2l5 5 5-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {rangeMenuOpen && (
                  <div className="range-menu" role="listbox" aria-label="集数范围">
                    {rangeOptions.map((o) => {
                      const on = selRange === o.value;
                      return (
                        <button
                          key={o.value}
                          type="button"
                          role="option"
                          aria-selected={on}
                          className={`range-opt${on ? " is-on" : ""}`}
                          onClick={() => pickRange(o.value)}
                        >
                          <span className="range-opt-text">{o.label}</span>
                          <span className="range-check" aria-hidden="true">
                            <svg viewBox="0 0 12 12">
                              <path
                                d="M2.4 6.3l2.4 2.4 4.8-5.2"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </span>
            </div>
            <div className="col-list">
              <div className="quick-grid">
                {listEps.map((ep) => {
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
                        <img src={ep.cover || collection.cover || ART(meta.art)} alt="" />
                        <span className="quick-no">第 {ep.no} 集</span>
                        {flag && <span className="quick-state">{flag}</span>}
                      </span>
                      <strong title={ep.title}>{ep.title}</strong>
                      <small>{fmtDur(ep.duration)}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </KidStage>
  );
}

/** 合集详情入口：所有尺寸共用同一套原型界面，由舞台响应式适配 */
export default function CollectionPage() {
  return <KidCollectionStage />;
}
