"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { kidArtSrc } from "@/lib/kid-theme";

/* ============================================================
   宝宝端 V3 通用零件（黏土玩具主题）
   与 prototype/index.html 的 logo / 圆按钮 / 磁贴 / 状态卡一一对应
   ============================================================ */

export function KidLogo({ className = "kd-logo" }: { className?: string }) {
  return (
    <span className={className} aria-hidden>
      <svg viewBox="0 0 64 64">
        <rect x="7" y="6" width="50" height="52" rx="18" fill="#F3B01F" />
        <rect x="7" y="3" width="50" height="50" rx="18" fill="#FFD44A" />
        <circle cx="25" cy="27" r="3.4" fill="#7A4B12" />
        <circle cx="40" cy="27" r="3.4" fill="#7A4B12" />
        <path
          d="M25 37c3.8 4.6 10.2 4.6 14 0"
          stroke="#7A4B12"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="19" cy="34" r="3" fill="#FFB07A" opacity=".8" />
        <circle cx="46" cy="34" r="3" fill="#FFB07A" opacity=".8" />
      </svg>
    </span>
  );
}

export function KidBrand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="kd-brand" aria-label="BabyVideo，回到首页">
      <KidLogo />
      <span className="kd-brand-name">BabyVideo</span>
    </Link>
  );
}

export function IconBack({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M15 4.5 7.5 12l7.5 7.5" />
    </svg>
  );
}

export function IconLock({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="5" y="10.5" width="14" height="10" rx="3" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconStar({
  filled,
  className = "",
}: {
  filled?: boolean;
  className?: string;
}) {
  return filled ? (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6Z" />
    </svg>
  ) : (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.1 6.6 20l1-6.1-4.4-4.3 6.1-.9L12 3.2Z" />
    </svg>
  );
}

export function IconArrow({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h13M12.5 5.5 19 12l-6.5 6.5" />
    </svg>
  );
}

export function IconPlay({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7.5 4.8v14.4c0 1 1.1 1.6 2 1.1l11-7.2c.8-.5.8-1.7 0-2.2l-11-7.2c-.9-.5-2 .1-2 1.1Z" />
    </svg>
  );
}

/** 子页面天空头部：圆返回键 + 小标题 + 大标题 + 右侧（默认家长入口） */
export function KidSubHead({
  backHref = "/",
  backLabel = "返回首页",
  eyebrow,
  title,
  right,
}: {
  backHref?: string;
  backLabel?: string;
  eyebrow?: string;
  title: ReactNode;
  right?: ReactNode;
}) {
  return (
    <header className="kd-sub-head">
      <Link href={backHref} className="kd-round-btn" aria-label={backLabel}>
        <IconBack />
      </Link>
      <div className="kd-sub-titles">
        {eyebrow ? <span className="kd-eyebrow">{eyebrow}</span> : null}
        <h1>{title}</h1>
      </div>
      <div className="kd-sub-actions">{right ?? <KidParentBtn />}</div>
    </header>
  );
}

/** 天空顶部右侧的「家长」入口 */
export function KidParentBtn() {
  return (
    <Link href="/parent" className="kd-parent-btn" aria-label="家长入口，需要访问密码">
      <IconLock />
      <span>家长</span>
    </Link>
  );
}

/** 天空装饰（太阳光晕 + 云朵） */
export function KidSky() {
  return (
    <div className="kd-sky" aria-hidden>
      <span className="kd-sun-glow" />
      <span className="kd-cloud" style={{ left: "8%", top: 66, opacity: 0.7, transform: "scale(.8)" }} />
      <span className="kd-cloud" style={{ right: "18%", top: 24, opacity: 0.55, transform: "scale(.58)" }} />
    </div>
  );
}

/** 首页草坡装饰 */
export function KidHill() {
  return (
    <div className="kd-hill" aria-hidden>
      <svg viewBox="0 0 340 132" fill="none">
        <path d="M36 132C82 74 168 44 246 60c38 8 70 34 94 72H36Z" fill="#BFE28E" />
        <path d="M128 132c26-34 72-54 122-48 34 4 62 22 86 48H128Z" fill="#A6D574" />
      </svg>
    </div>
  );
}

/** 插画磁贴（首页分类 / 收藏 / 接着看共用） */
export function KidTile({
  href,
  label,
  art,
  c1,
  c2,
  ink,
  badge,
  progress,
  onActivate,
}: {
  href: string;
  label: string;
  art: string;
  c1: string;
  c2: string;
  ink: string;
  badge?: string;
  progress?: number;
  onActivate?: () => void;
}) {
  return (
    <Link
      href={href}
      className="kd-tile"
      style={
        {
          ["--c1" as string]: c1,
          ["--c2" as string]: c2,
          ["--ci" as string]: ink,
        } as React.CSSProperties
      }
      aria-label={badge ? `${label}，${badge}` : label}
      onClick={onActivate}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="kd-tile-art" src={art} alt="" loading="lazy" />
      {badge && <span className="kd-tile-badge">{badge}</span>}
      <span className="kd-tile-pill">{label}</span>
      {typeof progress === "number" && progress > 0 && (
        <span className="kd-tile-progress" aria-hidden>
          <i style={{ width: `${Math.min(100, Math.max(2, progress))}%` }} />
        </span>
      )}
    </Link>
  );
}

/** 占位磁贴：去挑一个故事 / 发现更多 */
export function KidAddTile({
  href,
  label,
  sub,
  onClick,
}: {
  href?: string;
  label: string;
  sub?: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="kd-tile-add-plus" aria-hidden>
        ＋
      </span>
      <strong>{label}</strong>
      {sub && <small>{sub}</small>}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className="kd-tile is-add" onClick={onClick}>
        {inner}
      </button>
    );
  }
  return (
    <Link href={href ?? "/"} className="kd-tile is-add">
      {inner}
    </Link>
  );
}

/** 状态卡：加载失败 / 暂无内容 / 待开放 */
export function KidState({
  title,
  desc,
  art,
  artSvg,
  actions,
}: {
  title: string;
  desc: string;
  art?: string;
  artSvg?: ReactNode;
  actions?: Array<{ label: string; href?: string; onClick?: () => void; ghost?: boolean }>;
}) {
  return (
    <div className="kd-state">
      <div className="kd-state-art" aria-hidden>
        {art ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={art} alt="" />
        ) : (
          artSvg
        )}
      </div>
      <h2>{title}</h2>
      <p>{desc}</p>
      {actions && actions.length > 0 && (
        <div className="kd-state-actions">
          {actions.map((a) =>
            a.href ? (
              <Link
                key={a.label}
                href={a.href}
                className={`kd-state-btn ${a.ghost ? "ghost" : ""}`}
              >
                {a.label}
              </Link>
            ) : (
              <button
                key={a.label}
                type="button"
                onClick={a.onClick}
                className={`kd-state-btn ${a.ghost ? "ghost" : ""}`}
              >
                {a.label}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

/** 原型里的云朵小人（加载失败）与嫩芽（暂无内容）插画 */
export const KID_STATE_ART = {
  error: (
    <svg viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="50" fill="#EAF6FF" />
      <path
        d="M30 72c0-11 8-19 19-19 5-14 25-16 33-3 12 0 20 9 20 20 0 12-9 20-21 20H47c-10 0-17-7-17-18Z"
        fill="#9FD4F5"
      />
      <circle cx="48" cy="69" r="4" fill="#3F6E90" />
      <circle cx="72" cy="69" r="4" fill="#3F6E90" />
      <path d="M51 84c6-5 13-5 19 0" stroke="#3F6E90" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path
        d="M82 28l8 14h-11l7 14"
        stroke="#FF9C62"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  ),
  empty: (
    <svg viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="50" fill="#F0F8E9" />
      <ellipse cx="60" cy="98" rx="34" ry="9" fill="#E7D3B6" />
      <path d="M60 96V56" stroke="#6DAE65" strokeWidth="7" strokeLinecap="round" />
      <path d="M60 70C44 68 36 56 36 44c14 0 24 10 24 26Z" fill="#8FD083" />
      <path d="M60 60c14-2 22-12 22-24-14 0-22 10-22 24Z" fill="#6DC17A" />
      <circle cx="60" cy="42" r="9" fill="#FFD54A" />
      <path d="M60 42l5-5" stroke="#D99A1E" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
};

/** 首页分页圆点 */
export function KidDots({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (p: number) => void;
}) {
  return (
    <div className="kd-dots" role="tablist" aria-label="首页分页">
      {Array.from({ length: total }, (_, i) => i + 1).map((p) => (
        <button
          key={p}
          type="button"
          role="tab"
          aria-selected={p === page}
          aria-label={`第 ${p} 页：${["分类", "接着看", "我的收藏"][p - 1] ?? ""}`}
          className={`kd-dot ${p === page ? "on" : ""}`}
          onClick={() => onChange(p)}
        />
      ))}
    </div>
  );
}

export { kidArtSrc };
