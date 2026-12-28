"use client";

import { useEffect, useRef, useState } from "react";

export type SelectOption = {
  value: string;
  label: string;
  emoji?: string;
  hint?: string;
  dot?: string;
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
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
    up: boolean;
  } | null>(null);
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

  const openPanel = () => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = Math.max(minWidth, r.width);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - r.bottom;
    const up = spaceBelow < 200 && r.top > spaceBelow;
    setPos({ top: up ? r.top - 6 : r.bottom + 6, left, width, up });
    setKw("");
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => searchRef.current?.focus(), 30);
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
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

      {open && pos && (
        <div
          ref={panelRef}
          style={{
            position: "fixed",
            top: pos.top,
            left: pos.left,
            width: pos.width,
            transform: pos.up ? "translateY(-100%)" : undefined,
          }}
          className="z-[90] bg-white rounded-2xl border border-slate-200/90 shadow-[0_18px_44px_-12px_rgba(15,23,42,0.25)] overflow-hidden animate-pop"
        >
          {showSearch && (
            <div className="p-2 border-b border-slate-100">
              <div className="relative">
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
            </div>
          )}
          <div className="max-h-60 overflow-y-auto p-1.5">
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
        </div>
      )}
    </>
  );
}
