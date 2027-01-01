"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { Episode } from "@/lib/data";
import { episodeRanges, episodeRangeIndexOfNo } from "@/lib/core";
import { getWatchProgress, isProgressCompleted, RESUME_MIN_SEC } from "@/lib/watch-progress";
import { ART } from "./assets";

/* ---------------- 原型里的内联 SVG ---------------- */
// 品牌标志：与首页参考图一致的 3D 播放三角笑脸（三端共用同一张素材 brand-logo.png）
export const BRAND_SVG = (
  // eslint-disable-next-line @next/next/no-img-element
  <img className="brand-logo" src={ART("brand-logo")} alt="" aria-hidden="true" draggable={false} />
);

export const BACK_SVG = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 4.5 7.5 12l7.5 7.5" />
  </svg>
);

export const LOCK_SVG = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="5" y="10.5" width="14" height="10" rx="3" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    <circle cx="12" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

export const PLAY_SVG = (
  <svg className="ico-play" viewBox="0 0 24 24" fill="currentColor">
    <path d="M7.5 4.8v14.4c0 1 1.1 1.6 2 1.1l11-7.2c.8-.5.8-1.7 0-2.2l-11-7.2c-.9-.5-2 .1-2 1.1Z" />
  </svg>
);

export const PAUSE_SVG = (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <rect x="5.5" y="4" width="4.8" height="16" rx="2" />
    <rect x="13.7" y="4" width="4.8" height="16" rx="2" />
  </svg>
);

export const RETRY_SVG = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 12a8 8 0 1 1-2.6-5.9" />
    <path d="M20 4v4h-4" />
  </svg>
);

export const ARROW_SVG = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h13M12.5 5.5 19 12l-6.5 6.5" />
  </svg>
);

export const DEL_SVG = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5-6 5-6Z" />
    <path d="M12.5 9.5l5 5m0-5-5 5" />
  </svg>
);

export const HILL_SVG = (
  <svg viewBox="0 0 340 132" fill="none" aria-hidden="true">
    <path d="M36 132C82 74 168 44 246 60c38 8 70 34 94 72H36Z" fill="#BFE28E" />
    <path d="M128 132c26-34 72-54 122-48 34 4 62 22 86 48H128Z" fill="#A6D574" />
    <g transform="translate(248 86)">
      <circle cx="0" cy="-12" r="9" fill="#FFFDF6" />
      <circle cx="12" cy="0" r="9" fill="#FFFDF6" />
      <circle cx="0" cy="12" r="9" fill="#FFFDF6" />
      <circle cx="-12" cy="0" r="9" fill="#FFFDF6" />
      <circle cx="0" cy="0" r="7" fill="#FFD54A" />
    </g>
    <g transform="translate(294 104)">
      <circle cx="0" cy="-6" r="5" fill="#FFE072" />
      <circle cx="6" cy="0" r="5" fill="#FFE072" />
      <circle cx="0" cy="6" r="5" fill="#FFE072" />
      <circle cx="-6" cy="0" r="5" fill="#FFE072" />
      <circle cx="0" cy="0" r="4" fill="#F5A623" />
    </g>
  </svg>
);

export const STATE_ART_ERROR = (
  <svg viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="50" fill="#EAF6FF" />
    <path d="M30 72c0-11 8-19 19-19 5-14 25-16 33-3 12 0 20 9 20 20 0 12-9 20-21 20H47c-10 0-17-7-17-18Z" fill="#9FD4F5" />
    <circle cx="48" cy="69" r="4" fill="#3F6E90" />
    <circle cx="72" cy="69" r="4" fill="#3F6E90" />
    <path d="M51 84c6-5 13-5 19 0" stroke="#3F6E90" strokeWidth="4" fill="none" strokeLinecap="round" />
    <path d="M82 28l8 14h-11l7 14" stroke="#FF9C62" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

export const STATE_ART_EMPTY = (
  <svg viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="50" fill="#F0F8E9" />
    <ellipse cx="60" cy="98" rx="34" ry="9" fill="#E7D3B6" />
    <path d="M60 96V56" stroke="#6DAE65" strokeWidth="7" strokeLinecap="round" />
    <path d="M60 70C44 68 36 56 36 44c14 0 24 10 24 26Z" fill="#8FD083" />
    <path d="M60 60c14-2 22-12 22-24-14 0-22 10-22 24Z" fill="#6DC17A" />
    <circle cx="60" cy="42" r="9" fill="#FFD54A" />
    <path d="M60 42l5-5" stroke="#D99A1E" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export const STAR_ON = (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6Z" />
  </svg>
);
export const STAR_OFF = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round">
    <path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.1 6.6 20l1-6.1-4.4-4.3 6.1-.9L12 3.2Z" />
  </svg>
);

/** 与原型一致的时长格式：3 分 12 秒 / 5 分钟 / 40 秒 */
export function fmtDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} 秒`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? `${m} 分 ${r} 秒` : `${m} 分钟`;
}

export function BrandRow({ className = "" }: { className?: string }) {
  return (
    <div className={`brand-row ${className}`}>
      {BRAND_SVG}
      <span className="brand-name">BabyVideo</span>
    </div>
  );
}

export function ParentLink() {
  return (
    <Link className="parent-btn" href="/parent" aria-label="家长入口，需要访问密码">
      {LOCK_SVG}
      <span>家长</span>
    </Link>
  );
}

/** 二级页天空头：返回 + 眉标/标题 + 右侧操作 */
export function SubTop({
  eyebrow,
  title,
  right,
  backHref = "/",
}: {
  eyebrow: string;
  title: string;
  right?: React.ReactNode;
  backHref?: string;
}) {
  return (
    <>
      <div className="sub-sky" aria-hidden="true">
        <span className="sun-glow" />
        <span className="cloud" style={{ left: 1010, top: 58, transform: "scale(.82)", opacity: 0.7 }} />
        <span className="cloud" style={{ left: 880, top: 16, transform: "scale(.56)", opacity: 0.55 }} />
      </div>
      <header className="sub-top">
        <Link className="round-btn" href={backHref} aria-label="返回首页">
          {BACK_SVG}
        </Link>
        <div className="sub-titles">
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
        </div>
        <div className="sub-top-right">
          {right}
          <ParentLink />
        </div>
      </header>
    </>
  );
}

/** 二级页状态卡（与首页 stateCard 同款） */
export function StateCard({
  art,
  svg,
  title,
  desc,
  actions,
}: {
  art?: string;
  svg?: React.ReactNode;
  title: string;
  desc: string;
  actions: { label: string; ghost?: boolean; onClick?: () => void; href?: string }[];
}) {
  return (
    <div className="home-alt-panel">
      <div className="home-state-card">
        {art ? (
          <div className="state-art">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ART(art)} alt="" style={{ width: 132, height: 132, borderRadius: 36, objectFit: "cover" }} />
          </div>
        ) : (
          <div className="state-art">{svg}</div>
        )}
        <h2>{title}</h2>
        <p>{desc}</p>
        <div className="state-actions">
          {actions.map((a) =>
            a.href ? (
              <Link key={a.label} href={a.href} className={`state-btn ${a.ghost ? "ghost" : ""}`}>
                {a.label}
              </Link>
            ) : (
              <button key={a.label} type="button" className={`state-btn ${a.ghost ? "ghost" : ""}`} onClick={a.onClick}>
                {a.label}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   选集抽屉（prototype .sheet-layer / .ep-sheet）
   合集页与播放器共用；点故事走 onPick，关闭走 onClose
   ============================================================ */
export function EpisodeSheet({
  art,
  collectionCover,
  episodes,
  mode,
  currentEpId,
  onPick,
  onClose,
  initialTab,
  variant = "sheet",
}: {
  art: string;
  collectionCover?: string;
  episodes: Episode[];
  mode: "collection" | "player";
  currentEpId?: string | null;
  onPick: (ep: Episode) => void;
  onClose: () => void;
  initialTab?: number;
  /** sheet：底部弹层（竖屏 / 舞台）；drawer：手机与平板横屏播放页的右侧抽屉 */
  variant?: "sheet" | "drawer";
}) {
  const ranges = useMemo(() => episodeRanges(episodes), [episodes]);
  const [tab, setTab] = useState<number>(() => {
    if (typeof initialTab === "number") return initialTab;
    if (!currentEpId) return 0;
    const ep = episodes.find((e) => e.id === currentEpId);
    if (!ep) return 0;
    const idx = episodeRangeIndexOfNo(ranges, ep.no);
    return idx >= 0 ? idx + 1 : 0;
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const tabs = useMemo(() => ["全部", ...ranges.map((r) => r.label)], [ranges]);
  const list = useMemo(() => {
    if (tab === 0) return [...episodes].sort((a, b) => a.no - b.no);
    return ranges[tab - 1]?.items ?? [];
  }, [episodes, ranges, tab]);

  const listEl = (
    <div className="ep-sheet-list">
      {list.map((ep) => {
        const p = getWatchProgress(ep.id);
        const current = currentEpId === ep.id;
        let flag = "";
        if (current) flag = mode === "player" ? "正在看" : "上次看到";
        else if (p && isProgressCompleted(p)) flag = "已看完";
        else if (p && p.posSec >= RESUME_MIN_SEC) {
          const dur = p.durationSec > 0 ? p.durationSec : ep.duration;
          const pct = dur > 0 ? Math.max(1, Math.min(99, Math.round((p.posSec / dur) * 100))) : 0;
          flag = `看到 ${pct}%`;
        }
        return (
          <button
            key={ep.id}
            type="button"
            className={`ep-item ${current ? "current" : ""}`}
            aria-current={current && mode === "player" ? "true" : undefined}
            aria-label={`第 ${ep.no} 集 ${ep.title}`}
            onClick={() => onPick(ep)}
          >
            <span className="ep-thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ep.cover || collectionCover || ART(art)} alt="" />
            </span>
            <span className="ep-copy">
              <b title={ep.title}>{ep.title}</b>
              <small>
                第 {ep.no} 集 · {fmtDur(ep.duration)}
              </small>
              {flag && <span className="ep-flag">{flag}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );

  if (variant === "drawer") {
    const activeLabel = tabs[tab] ?? "全部";
    return (
      <div className="sheet-layer drawer" role="dialog" aria-modal="true" aria-label="选集">
        <div className="sheet-backdrop" onClick={onClose} />
        <div className="ep-drawer">
          <div className="ep-drawer-head">
            <h3>挑一个小故事</h3>
            <span>共 {episodes.length} 集</span>
          </div>
          <div className="ep-range">
            <button
              type="button"
              className="ep-range-btn"
              aria-haspopup="listbox"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <small>分集选择</small>
              <b>{activeLabel}</b>
              <span className="ep-range-arrow" aria-hidden="true">
                {menuOpen ? "▴" : "▾"}
              </span>
            </button>
            {menuOpen && (
              <div className="ep-range-menu" role="listbox" aria-label="分集范围">
                {tabs.map((label, i) => (
                  <button
                    key={label + i}
                    type="button"
                    role="option"
                    aria-selected={i === tab}
                    className={`ep-range-opt ${i === tab ? "on" : ""}`}
                    onClick={() => {
                      setTab(i);
                      setMenuOpen(false);
                    }}
                  >
                    <span>{label}</span>
                    {i === tab && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
          {listEl}
          <button type="button" className="ep-sheet-close" onClick={onClose}>
            关　闭
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="sheet-layer" role="dialog" aria-modal="true" aria-label="选集">
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="ep-sheet">
        <div className="sheet-grip" />
        <div className="ep-sheet-head">
          <h3>挑一个小故事</h3>
          <span>共 {episodes.length} 集</span>
        </div>
        <div className="ep-sheet-tabs" role="tablist" aria-label="分集区间">
          {tabs.map((label, i) => (
            <button
              key={label + i}
              type="button"
              className={`ep-sheet-tab ${i === tab ? "on" : ""}`}
              role="tab"
              aria-selected={i === tab}
              onClick={() => setTab(i)}
            >
              {label}
            </button>
          ))}
        </div>
        {listEl}
        <button type="button" className="ep-sheet-close" onClick={onClose}>
          关　闭
        </button>
      </div>
    </div>
  );
}

/** 供页面写内联 CSS 变量 */
export function vars(v: Record<string, string | number>): CSSProperties {
  return v as CSSProperties;
}
