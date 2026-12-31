"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { useContent } from "@/lib/content-context";
import { evaluate, visibleCollection, type GateContext } from "@/lib/core";
import type { Collection } from "@/lib/data";
import { KID_CATS, kidCat, kidCatOfCollection, paceText } from "@/lib/kid-theme";
import {
  collectionResume,
  getWatchProgress,
  type ResumeTarget,
} from "@/lib/watch-progress";
import KidStage from "@/components/kid-proto/stage";
import { ART } from "@/components/kid-proto/assets";
import { ARROW_SVG, PLAY_SVG, SubTop, vars } from "@/components/kid-proto/ui";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * 分类 / 我的收藏页（100% 还原 prototype/index.html 的 sub-screen category）：
 * 天空头（返回 + 眉标/标题 + 家长入口）+ 纸张面板（分类头图 + 4 列合集卡）。
 * 收藏页使用紧凑卡片（compact）。
 */
export default function KidCategoryScreen({ catId }: { catId: string }) {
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
  const { collections, episodes, episodesOf, favorites, loading } = useContent();
  const isFav = catId === "favorites";
  const meta = isFav || KID_CATS[catId] ? kidCat(catId) : null;

  // 观看记录只在客户端读取
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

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

  if (!meta) {
    return (
      <KidStage>
        <section className="screen sub-screen is-active">
          <SubTop eyebrow="动画分类" title="找不到这个分类" />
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
              <h2>找不到这个分类</h2>
              <p>回到首页，点一个喜欢的图案吧。</p>
              <Link className="cta-btn" href="/">
                <span className="cta-ico">{PLAY_SVG}</span>
                去挑一个故事
              </Link>
            </div>
          </div>
        </section>
      </KidStage>
    );
  }

  const visible = collections.filter((c) => visibleCollection(c, gateCtx));
  // 收藏顺序按 content-context favorites
  const favItems = isFav
    ? favorites
        .map((id) => visible.find((c) => c.id === id))
        .filter((c): c is Collection => Boolean(c))
    : [];
  const list = isFav
    ? favItems
    : visible.filter((c) => c.cat.includes(catId));

  const showLoading = loading && collections.length === 0;
  const compact = isFav;

  const resumeOf = (c: Collection): { resume: ResumeTarget; epNo: number; pct: number } | null => {
    if (!ready) return null;
    const eps = episodesOf(c.id);
    const candidates = episodes.filter(
      (e) => e.collectionId === c.id && evaluate(e, c, gateCtx) !== "NotVisible"
    );
    const res = collectionResume(c.id, candidates.length ? candidates : eps);
    if (!res) return null;
    const ep = eps.find((e) => e.id === res.episodeId);
    if (!ep) return null;
    const p = getWatchProgress(ep.id);
    const dur = p && p.durationSec > 0 ? p.durationSec : ep.duration;
    const pct = dur > 0 ? clamp(Math.round((res.posSec / dur) * 100), 1, 99) : 0;
    return { resume: res, epNo: ep.no, pct };
  };

  return (
    <KidStage>
      <section className="screen sub-screen is-active">
        <SubTop
          eyebrow={`${isFav ? "收藏" : "分类"} · ${list.length} 个故事`}
          title={meta.name}
        />
        <div className="paper-panel cat-panel">
          {showLoading ? (
            <div className="cat-empty">
              <h2>正在准备故事…</h2>
            </div>
          ) : list.length === 0 ? (
            <div className="cat-empty">
              <div className="state-art">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ART("star")}
                  alt=""
                  style={{ width: 132, height: 132, borderRadius: 36, objectFit: "cover" }}
                />
              </div>
              <h2>{isFav ? "还没有喜欢的故事" : "这里还没有合适的故事"}</h2>
              <p>
                {isFav
                  ? "点开喜欢的动画，按一下星星就能收藏啦。"
                  : "可以换一个分类看看，或请家长在设置里调整生日与节奏选项。"}
              </p>
              <Link className="cta-btn" href="/">
                <span className="cta-ico">{PLAY_SVG}</span>
                去挑一个故事
              </Link>
            </div>
          ) : (
            <>
              <div className="cat-hero" style={vars({ "--soft": meta.soft })}>
                <span className="cat-hero-art">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ART(meta.art)} alt="" />
                </span>
                <div className="cat-hero-copy">
                  <strong>{meta.tagline}</strong>
                  <span>{meta.sub}</span>
                </div>
                <span className="cat-hero-chip">
                  {isFav ? "喜欢的故事都在这里" : `共 ${list.length} 个故事`}
                </span>
              </div>
              <div className={`lib-grid ${compact ? "compact" : ""}`}>
                {list.map((c) => {
                  const cm = kidCatOfCollection(c.cat);
                  const eps = episodesOf(c.id);
                  const rs = resumeOf(c);
                  const badge = compact
                    ? rs
                      ? `看到 ${rs.pct}%`
                      : `共 ${eps.length} 集`
                    : rs
                      ? `上次看到第 ${rs.epNo} 集`
                      : `共 ${eps.length} 集`;
                  return (
                    <Link
                      key={c.id}
                      className={`lib-card ${compact ? "compact" : "tall"}`}
                      href={`/collection/${encodeURIComponent(c.id)}`}
                      aria-label={`${c.title}，${c.desc}`}
                      style={vars({
                        "--c1": cm.c1,
                        "--c2": cm.c2,
                        "--ci": cm.ink,
                        "--soft": cm.soft,
                      })}
                    >
                      <span className="lib-art">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={c.cover || ART(cm.art)} alt="" />
                      </span>
                      <span className="lib-badge">{badge}</span>
                      <span className="lib-pill" title={c.title}>
                        <span className="lib-pill-text">{c.title}</span>
                      </span>
                      {compact ? null : <span className="lib-desc">{c.desc}</span>}
                      {compact && rs ? (
                        <span className="lib-progress" style={{ margin: "10px 18px 0" }}>
                          <i style={{ width: `${rs.pct}%` }} />
                        </span>
                      ) : null}
                      <span className="lib-meta">
                        <span>
                          共 {eps.length} 集 · {paceText(c.pace)}
                        </span>
                        <span className="lib-arrow">{ARROW_SVG}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </KidStage>
  );
}

