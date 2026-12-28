"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type SelectOption = {
  value: string;
  label: string;
  emoji?: string;
  hint?: string;
  dot?: string;
};

type MenuPos = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  up: boolean;
  triggerTop: number;
};

export function SelectMenu({
  value,
  onChange,
  options,
  placeholder = "请选择",
  className = "",
  icon,
  searchable,
  ariaLabel,
  minWidth = 180,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  icon?: React.ReactNode;
  searchable?: boolean;
  ariaLabel?: string;
  minWidth?: number;
}) {
  const [open, setOpen] = useState(false);
  const [kw, setKw] = useState("");
  const [pos, setPos] = useState<MenuPos | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.value === value);
  const showSearch = searchable ?? options.length > 6;
  const filtered = kw.trim()
    ? options.filter((o) =>
        `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(kw.trim().toLowerCase())
      )
    : options;

  const computePos = (): MenuPos | null => {
    const el = triggerRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const margin = 10;
    const gap = 6;
    const width = Math.max(minWidth, r.width);
    const left = Math.max(margin, Math.min(r.left, window.innerWidth - width - margin));
    const below = window.innerHeight - r.bottom - margin - gap;
    const above = r.top - margin - gap;
    const up = below < 180 && above > below;
    const maxHeight = Math.min(272, Math.max(80, up ? above : below));
    return {
      top: up ? r.top - gap - maxHeight : r.bottom + gap,
      left,
      width,
      maxHeight,
      up,
      triggerTop: r.top,
    };
  };

  const openPanel = () => {
    const next = computePos();
    if (!next) return;
    setPos(next);
    setKw("");
    setOpen(true);
  };

  // 上翻时按面板实际高度贴紧触发按钮上方，避免留出空档或超出视口
  useLayoutEffect(() => {
    if (!open || !pos?.up || !panelRef.current) return;
    const h = panelRef.current.offsetHeight;
    const wanted = Math.max(10, pos.triggerTop - 6 - h);
    if (Math.abs(wanted - pos.top) > 1) {
      setPos((p) => (p ? { ...p, top: wanted } : p));
    }
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 30);
    // 点击空白处 / Esc 均不关闭；滚动与缩放时跟随触发按钮重新定位
    let raf = 0;
    const onViewportChange = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setPos(computePos());
      });
    };
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      clearTimeout(t);
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPanel())}
        className={`inline-flex items-center gap-1.5 min-w-0 text-left outline-none transition ${
          className ||
          "h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:border-blue-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        } ${open ? "!border-blue-400 ring-2 ring-blue-100" : ""}`}
      >
        {icon && <span className="shrink-0">{icon}</span>}
        <span className="truncate flex-1 min-w-0">
          {selected ? (
            <>
              {selected.emoji && <span className="mr-1">{selected.emoji}</span>}
              {selected.label}
            </>
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </span>
        {selected?.hint && (
          <span className="text-[11px] font-medium text-slate-400 shrink-0 hidden sm:inline">
            {selected.hint}
          </span>
        )}
        <svg
          viewBox="0 0 16 16"
          className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>

      {open &&
        pos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panelRef}
          style={{
            position: "fixed",
            top: pos.top,
            left: pos.left,
            width: pos.width,
            maxHeight: pos.maxHeight,
          }}
          className="z-[90] bg-white rounded-2xl border border-slate-200/90 shadow-[0_18px_44px_-12px_rgba(15,23,42,0.25)] overflow-hidden flex flex-col animate-fade"
        >
          <div className="p-2 border-b border-slate-100 shrink-0 flex items-center gap-1.5">
            {showSearch ? (
              <div className="relative flex-1 min-w-0">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none">
                  🔍
                </span>
                <input
                  ref={searchRef}
                  value={kw}
                  onChange={(e) => setKw(e.target.value)}
                  placeholder="搜索选项…"
                  className="w-full h-8 pl-7 pr-2 rounded-lg border border-slate-200 bg-slate-50 text-xs outline-none focus:bg-white focus:border-blue-400"
                />
              </div>
            ) : (
              <span className="flex-1 px-1 text-xs font-bold text-slate-400">
                选择选项
              </span>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 font-bold text-xs"
              aria-label="关闭选择列表"
              title="关闭"
            >
              ✕
            </button>
          </div>
          <div className="overflow-y-auto p-1.5 flex-1 min-h-0">
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-slate-400">
                无匹配选项
              </div>
            ) : (
              filtered.map((o) => {
                const active = o.value === value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition ${
                      active
                        ? "bg-blue-50 text-blue-600 font-extrabold"
                        : "text-slate-600 font-bold hover:bg-slate-50"
                    }`}
                  >
                    {o.dot && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ background: o.dot }}
                      />
                    )}
                    {o.emoji && (
                      <span className="text-base leading-none shrink-0">
                        {o.emoji}
                      </span>
                    )}
                    <span className="truncate flex-1 min-w-0">{o.label}</span>
                    {o.hint && (
                      <span className="text-[11px] font-medium text-slate-400 shrink-0">
                        {o.hint}
                      </span>
                    )}
                    {active && <span className="text-blue-500 shrink-0">✓</span>}
                  </button>
                );
              })
            )}
          </div>
        </div>,
          document.body
        )}
    </>
  );
}
