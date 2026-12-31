"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, TouchEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBaby } from "@/lib/baby-context";
import type { RecentEntry } from "@/lib/content-context";
import { useContent } from "@/lib/content-context";
import { evaluate, visibleCollection, type GateContext } from "@/lib/core";
import type { Collection } from "@/lib/data";
import { kidCat, kidCatOfCollection } from "@/lib/kid-theme";
import KidStage, { kidToast } from "@/components/kid-proto/stage";
import {
  ART,
  DOT_X,
  DOT_Y,
  HOME_HOT,
  HOME_PAGES,
  PANEL_TOP,
  TILE_RECTS,
} from "@/components/kid-proto/assets";
import {
  BRAND_SVG,
  HILL_SVG,
  LOCK_SVG,
  STATE_ART_EMPTY,
  STATE_ART_ERROR,
} from "@/components/kid-proto/ui";

type AltTile =
  | { kind: "col"; col: Collection; badge: string; progress?: number; cover?: string }
  | { kind: "add"; label: string; sub: string };

/**
 * 宝宝首页（100% 还原 prototype/index.html）：
 * 第 1 页直接铺参考图并叠加精确热区；第 2 页「接着看」、第 3 页「我的收藏」由同一套令牌绘制；
 * 底部 3 颗分页圆点；另有加载中 / 加载失败 / 暂无内容 / 今日时间用完状态与时间气泡。
 */
function KidHomeStage() {
  const router = useRouter();
  const {
    birthdaySet,
    synced,
    age,
    zone,
    dailyLimitSec,
    onceLimitSec,
    sessionUsedSec,
    dailyUsedSec,
    paceOnly,
    blockExternalLinks,
    dailyLocked,
    remainDailySec,
    newDayNotice,
    dismissNewDay,
  } = useBaby();
  const {
    collections: allCollections,
    episodesOf,
    favorites,
    recent,
    loading,
    error,
    refresh,
  } = useContent();

  const [page, setPage] = useState<number>(1);
  const [popOpen, setPopOpen] = useState(false);

  useEffect(() => {
    if (synced && !birthdaySet) router.replace("/birthday?from=onboarding");
  }, [synced, birthdaySet, router]);

  useEffect(() => {
    if (dailyLocked) setPage(1);
  }, [dailyLocked]);

  useEffect(() => {
    if (!newDayNotice) return;
    kidToast("新的一天开始啦，今天又可以看动画咯！");
    dismissNewDay();
  }, [newDayNotice, dismissNewDay]);

  useEffect(() => {
    if (!popOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popOpen]);

  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    goPage(page + (dx < 0 ? 1 : -1));
  };

  const goPage = (p: number) => {
    const next = Math.max(1, Math.min(3, p));
    setPopOpen(false);
    setPage(next);
  };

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

  const visibleCollections = allCollections.filter((c) => visibleCollection(c, gateCtx));
  const visibleIds = new Set(visibleCollections.map((c) => c.id));

  const continueList: RecentEntry[] = recent
    .filter(
      (r) =>
        r.episode &&
        r.collection &&
        visibleIds.has(r.collection.id) &&
        !r.completed &&
        r.posSec >= 3 &&
        evaluate(r.episode, r.collection, gateCtx) !== "NotVisible"
    )
    .slice(0, 8);

  const favCollections: Collection[] = favorites
    .map((id) => visibleCollections.find((c) => c.id === id))
    .filter((c): c is Collection => Boolean(c))
    .slice(0, 8);

  const remainMin = Math.ceil(remainDailySec / 60);
  const showLoading = loading && allCollections.length === 0;
  const showError = !showLoading && Boolean(error) && allCollections.length === 0;
  const showEmptyBase = !showLoading && !showError && allCollections.length === 0;
  const showNoMatch =
    !showLoading && !showError && allCollections.length > 0 && visibleCollections.length === 0;
  const isNormalBase = !showLoading && !showError && !showEmptyBase && !showNoMatch;
  const lockedNow = dailyLocked || remainMin <= 0;
  const state: "loading" | "error" | "empty" | "daily" | "normal" = showLoading
    ? "loading"
    : showError
      ? "error"
      : showEmptyBase || showNoMatch
        ? "empty"
        : lockedNow
          ? "daily"
          : "normal";
  const isNormal = state === "normal";
  const showAlt = (isNormal && page !== 1) || state === "loading" || state === "error" || state === "empty";
  const favCount = favorites.filter((id) => visibleIds.has(id)).length;

  const altTiles: AltTile[] = useMemo(() => {
    if (page === 2) {
      return continueList.map((r) => {
        const ep = r.episode!;
        const col = r.collection!;
        const dur = r.durationSec > 0 ? r.durationSec : ep.duration;
        const pctRaw = dur > 0 ? Math.round((r.posSec / dur) * 100) : 0;
        const pct = Math.max(2, Math.min(98, pctRaw));
        return {
          kind: "col" as const,
          col,
          badge: `第 ${ep.no} 集 · ${Math.max(1, Math.min(99, pctRaw))}%`,
          progress: pct,
          // 续看卡显示这一集自己的封面，缺省回退合集封面
          cover: ep.cover || col.cover,
        };
      });
    }
    return favCollections.map((col) => ({
      kind: "col" as const,
      col,
      badge: "★ 已收藏",
      cover: col.cover,
    }));
  }, [page, continueList, favCollections]);

  // 时间气泡数据（与 prototype renderPopover 完全一致）
  const totalSec = Math.max(1, dailyLimitSec);
  const remainSec = Math.max(0, remainDailySec);
  const usedSec = Math.max(0, totalSec - remainSec);
  const usedPct = Math.min(100, Math.max(0, Math.round((usedSec / totalSec) * 100)));
  const daily = state === "daily" || remainSec <= 0;
  const mins = Math.ceil(remainSec / 60);
  const ageText = `${age.years} 岁${age.months > 0 ? ` ${age.months} 个月` : ""}`;
  const canPop = state === "normal" || state === "daily";
  const hiSub =
    state === "loading"
      ? "正在准备今天的故事…"
      : state === "error"
        ? "故事们暂时躲起来了，点下面再试试"
        : state === "empty"
          ? "还没有可看的动画，请家长添加故事"
          : daily
            ? "今天的动画时间用完啦，明天再来吧"
            : "今天也有快乐的动画时间！";
  const bannerText =
    state === "loading"
      ? "正在准备今天的故事…"
      : state === "error"
        ? "内容加载失败"
        : state === "empty"
          ? "还没有可看的动画"
          : daily
            ? "今天的动画时间用完啦"
            : `今天还有 ${mins} 分钟动画时间`;

  const tiles = (() => {
    if (page === 2 && altTiles.length === 0) return null;
    if (page === 3 && altTiles.length === 0) return null;
    const list: AltTile[] = [...altTiles];
    if (list.length < 8) {
      list.push({
        kind: "add",
        label: page === 3 ? "发现更多故事" : "去挑一个故事",
        sub: page === 3 ? "看看别的分类" : "回到分类",
      });
    }
    return list.slice(0, 8);
  })();

  const renderTile = (item: AltTile, i: number) => {
    const r = TILE_RECTS[i];
    const top = r.top - PANEL_TOP;
    const pos: CSSProperties = { left: r.left, top, width: r.w, height: r.h };
    if (item.kind === "add") {
      return (
        <button
          key={`add-${i}`}
          type="button"
          className="htile add"
          style={pos}
          aria-label={item.label}
          onClick={() => goPage(1)}
        >
          <span className="add-plus">＋</span>
          <strong>{item.label}</strong>
          <small>{item.sub}</small>
        </button>
      );
    }
    const meta = kidCatOfCollection(item.col.cat);
    const cover = item.cover || ART(meta.art);
    const isContinue = page === 2;
    const href = isContinue ? "" : "";
    const onClick = () => {
      if (isContinue) {
        const rec = continueList[i];
        if (rec?.episode) router.push(`/player/${encodeURIComponent(rec.episode.id)}`);
      } else {
        router.push(`/collection/${encodeURIComponent(item.col.id)}`);
      }
    };
    return (
      <button
        key={`${item.col.id}-${i}`}
        type="button"
        className="htile"
        style={
          {
            ...pos,
            "--c1": meta.c1,
            "--c2": meta.c2,
            "--ci": meta.ink,
          } as CSSProperties
        }
        aria-label={`${item.col.title}，${item.badge}`}
        data-href={href}
        onClick={onClick}
      >
        <span className="htile-art" style={{ backgroundImage: `url('${cover}')` }} />
        <span className="htile-badge">{item.badge}</span>
        <span className="htile-pill" title={item.col.title}>
          <span className="htile-pill-text">{item.col.title}</span>
        </span>
        {item.progress ? (
          <span className="htile-progress">
            <i style={{ width: `${item.progress}%` }} />
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <KidStage>
      <section
        className={`screen home-screen is-active ${showAlt ? "has-alt" : "no-alt"}`}
        aria-label="BabyVideo 首页"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onClick={(e) => {
          if (!popOpen) return;
          const el = e.target as HTMLElement;
          if (!el.closest(".home-popover") && !el.closest(".hot-banner")) setPopOpen(false);
        }}
      >
        <div
          className="home-bg"
          role="img"
          aria-label="BabyVideo 首页：嗨，宝贝！今天也有快乐的动画时间！"
        />

        {/* 窄屏竖屏同一套首页的响应式排版：保留品牌 / 问候 / 时间横幅 / 2×4 分类卡 */}
        <div className="home-live">
          <div className="hl-bar">
            <div className="hl-brand">
              {BRAND_SVG}
              <span>BabyVideo</span>
            </div>
            <Link className="hl-parent" href="/parent" aria-label="家长入口，需要访问密码">
              {LOCK_SVG}
              <span>家长</span>
            </Link>
          </div>
          <div className="hl-hello">
            <div>
              <h1>嗨，宝贝！</h1>
              <p>{hiSub}</p>
            </div>
            <span className="hl-buddy" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ART("bunny")} alt="" />
            </span>
          </div>
          <div className="hl-body">
          <button
            type="button"
            className="hl-banner"
            disabled={!canPop}
            onClick={() => canPop && setPopOpen((v) => !v)}
            aria-label="查看今天的动画时间"
          >
            <span className="hl-banner-ico" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ART("star")} alt="" />
            </span>
            <span className="hl-banner-text">{bannerText}</span>
            {canPop && (
              <span className="hl-banner-arrow" aria-hidden="true">
                ›
              </span>
            )}
          </button>
          {!showAlt && (
            <div className="hl-grid">
              {HOME_HOT.map((item) => {
                const meta = kidCat(item.cat);
                const count =
                  item.cat === "favorites"
                    ? favCount
                    : allCollections.filter((c) => c.cat.includes(item.cat)).length;
                return (
                  <button
                    key={item.cat}
                    type="button"
                    className="hl-tile"
                    style={
                      {
                        "--c1": meta.c1,
                        "--c2": meta.c2,
                        "--ci": meta.ink,
                      } as CSSProperties
                    }
                    aria-label={`${item.label}，${count} 个故事`}
                    onClick={() =>
                      router.push(item.cat === "favorites" ? "/favorites" : `/category/${item.cat}`)
                    }
                  >
                    <span className="hl-art">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ART(meta.art)} alt="" />
                    </span>
                    <span className="hl-pill">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          </div>
        </div>

        {/* 参考图上的精确热区 */}
        <button
          type="button"
          className="hot hot-logo"
          aria-label="BabyVideo，回到首页第一页"
          onClick={() => goPage(1)}
        />
        <Link className="hot hot-parent" href="/parent" aria-label="家长入口，需要访问密码" />
        {isNormal && (
          <button
            type="button"
            className="hot hot-banner"
            aria-label="查看今天的动画时间"
            onClick={() => setPopOpen((v) => !v)}
          />
        )}
        {isNormal && page === 1 && (
          <div className="hot-cards">
            {HOME_HOT.map((item, i) => {
              const r = TILE_RECTS[i];
              const count =
                item.cat === "favorites"
                  ? favCount
                  : allCollections.filter((c) => c.cat.includes(item.cat)).length;
              return (
                <button
                  key={item.cat}
                  type="button"
                  className="hot hot-card"
                  style={{ left: r.left, top: r.top, width: r.w, height: r.h }}
                  data-tip={`${item.label} · ${count} 个故事`}
                  aria-label={`${item.label}，${count} 个故事`}
                  onClick={() =>
                    router.push(item.cat === "favorites" ? "/favorites" : `/category/${item.cat}`)
                  }
                />
              );
            })}
          </div>
        )}

        {/* 动态横幅（加载中 / 今日时间用完） */}
        {(state === "loading" || state === "daily") && (
          <div className={`home-banner-overlay ${state === "loading" ? "is-loading" : ""}`}>
            <span className="hb-star">
              {state === "loading" ? (
                <span style={{ fontSize: 34 }}>☁️</span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={ART("star")} alt="" />
              )}
            </span>
            <span className="hb-text">
              {state === "loading" ? "正在准备今天的故事…" : "今天的动画时间用完啦，明天再来吧"}
            </span>
          </div>
        )}

        {/* 第 2~3 页 / 加载 / 失败 / 空状态 */}
        {showAlt && (
          <div className="home-alt">
            {state === "loading" ? (
              <div className="home-alt-panel">
                {TILE_RECTS.map((r, i) => (
                  <div
                    key={i}
                    className="sk-tile"
                    style={{ left: r.left, top: r.top - PANEL_TOP, width: r.w, height: r.h }}
                  >
                    <span className="sk-pill" />
                  </div>
                ))}
                <div className="sk-dots">
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            ) : state === "error" ? (
              <div className="home-alt-panel">
                <div className="home-state-card">
                  <div className="state-art">{STATE_ART_ERROR}</div>
                  <h2>内容加载失败</h2>
                  <p>网络好像不太顺畅，请检查网络后再试一次。</p>
                  <div className="state-actions">
                    <button type="button" className="state-btn" onClick={() => refresh()}>
                      重新加载
                    </button>
                    <Link className="state-btn ghost" href="/parent">
                      家长设置
                    </Link>
                  </div>
                </div>
              </div>
            ) : state === "empty" ? (
              <div className="home-alt-panel">
                <div className="home-state-card">
                  <div className="state-art">{STATE_ART_EMPTY}</div>
                  <h2>还没有可看的动画</h2>
                  <p>请家长进入管理后台，新建合集、添加分集并上传视频，添加后这里就会自动出现。</p>
                  <div className="state-actions">
                    <button type="button" className="state-btn" onClick={() => refresh()}>
                      刷新看看
                    </button>
                    <Link className="state-btn ghost" href="/parent">
                      家长设置
                    </Link>
                  </div>
                </div>
              </div>
            ) : tiles === null ? (
              <div className="home-alt-panel">
                <div className="home-state-card">
                  <div className="state-art">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ART(page === 3 ? "star" : "book")}
                      alt=""
                      style={{ width: 132, height: 132, borderRadius: 36, objectFit: "cover" }}
                    />
                  </div>
                  <h2>{page === 3 ? "还没有喜欢的故事" : "还没有接着看的故事"}</h2>
                  <p>
                    {page === 3
                      ? "点开喜欢的动画，按一下星星就能收藏啦。"
                      : "挑一个喜欢的故事，看一会儿就会出现在这里。"}
                  </p>
                  <div className="state-actions">
                    <button type="button" className="state-btn" onClick={() => goPage(1)}>
                      去挑一个故事
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="home-alt-panel">
                {tiles.map(renderTile)}
                {DOT_X.map((x, i) => (
                  <span
                    key={x}
                    className={`dot-visual ${i + 1 === page ? "on" : ""}`}
                    style={{ left: x }}
                  />
                ))}
                <div className="home-hill">{HILL_SVG}</div>
              </div>
            )}
          </div>
        )}

        {/* 第 1 页：3 颗分页圆点（覆盖参考图上的 4 颗圆点） */}
        {!showAlt && (
          <div className="home-ref-dots" aria-hidden="true">
            <i className={page === 1 ? "on" : ""} style={{ left: 44 }} />
            <i className={page === 2 ? "on" : ""} style={{ left: 85 }} />
            <i className={page === 3 ? "on" : ""} style={{ left: 126 }} />
          </div>
        )}

        {/* 今日时间用完 */}
        {state === "daily" && (
          <>
            <div className="home-daily-veil" />
            <div className="home-lock-card">
              <div className="home-lock-art">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ART("moon")} alt="" />
              </div>
              <h2>今天看完啦</h2>
              <p>今天的动画时间用完啦，明天再来一起玩吧。</p>
              <button
                type="button"
                className="lock-btn"
                onClick={() => kidToast("明天再来一起看动画吧")}
              >
                知道啦
              </button>
            </div>
          </>
        )}

        {/* 分页圆点热区（正常状态下始终可点） */}
        {isNormal && (
          <div className="dot-hot-layer">
            {[1, 2, 3].map((p) => (
              <button
                key={p}
                type="button"
                className={`dot-hot ${page === p ? "on" : ""}`}
                style={{ left: DOT_X[p - 1], top: DOT_Y }}
                aria-label={`第 ${p} 页：${HOME_PAGES[p]}`}
                title={`第 ${p} 页 · ${HOME_PAGES[p]}`}
                onClick={() => goPage(p)}
              />
            ))}
          </div>
        )}

        {/* 时间气泡 */}
        {popOpen && (state === "normal" || state === "daily") && (
          <>
            <div className="home-pop-close" onClick={() => setPopOpen(false)} />
            <div className="home-popover">
              <div className="hp-head">
                <strong>今天的动画时间</strong>
                <button
                  type="button"
                  className="hp-close"
                  aria-label="关闭"
                  onClick={() => setPopOpen(false)}
                >
                  ×
                </button>
              </div>
              <div className="hp-big">
                {daily ? "今天用完啦" : `还剩 ${mins} 分钟`}
                <small>
                  {daily ? "明天再来一起玩" : `/ 每天最多 ${Math.round(totalSec / 60)} 分钟`}
                </small>
              </div>
              <div className="hp-bar">
                <i style={{ width: `${usedPct}%` }} />
              </div>
              <div className="hp-row">
                <span>已经看了 {Math.round(usedSec / 60)} 分钟</span>
                <span>{daily ? "已休息" : "还能再看一会儿"}</span>
              </div>
              <div className="hp-chips">
                <span className="hp-chip">单次最多 {Math.round(onceLimitSec / 60)} 分钟</span>
                <span className="hp-chip">
                  {ageText} · {zone}分区
                </span>
              </div>
              <p className="hp-tip">
                {daily
                  ? "今天的动画时间用完啦，好好休息，明天再来听新故事。"
                  : "看完一集记得起来走一走、喝点水，保护小眼睛。"}
              </p>
            </div>
          </>
        )}
      </section>
    </KidStage>
  );
}

/** 首页入口：所有尺寸共用同一套原型界面，由舞台按窗口尺寸响应式适配 */
export default function HomePage() {
  return <KidHomeStage />;
}
