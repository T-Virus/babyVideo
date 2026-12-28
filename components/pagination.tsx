"use client";

import { SelectMenu } from "@/components/select-menu";

const PAGE_SIZES = [10, 20, 50, 100];

export function Pagination({
  total,
  page,
  pageSize,
  onPage,
  onPageSize,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(total, current * pageSize);

  const start = Math.max(1, Math.min(current - 2, pages - 4));
  const end = Math.min(pages, start + 4);
  const slots: Array<number | "…"> = [];
  if (start > 1) {
    slots.push(1);
    if (start > 2) slots.push("…");
  }
  for (let i = start; i <= end; i++) slots.push(i);
  if (end < pages) {
    if (end < pages - 1) slots.push("…");
    slots.push(pages);
  }

  const btn =
    "h-8 min-w-8 px-2 rounded-lg text-xs font-bold transition disabled:opacity-35 disabled:cursor-not-allowed";

  return (
    <div className="shrink-0 px-3 sm:px-4 py-2.5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 text-slate-400 flex-wrap">
        <span>
          显示 <b className="text-slate-600">{from}–{to}</b> /{" "}
          <b className="text-slate-600">{total}</b> 条
        </span>
        <SelectMenu
          value={String(pageSize)}
          onChange={(v) => onPageSize(Number(v))}
          options={PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} 条 / 页` }))}
          ariaLabel="每页显示条数"
          minWidth={110}
          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:border-blue-300"
        />
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={current <= 1}
          onClick={() => onPage(1)}
          className={`${btn} text-slate-500 hover:bg-slate-100`}
          title="首页"
        >
          «
        </button>
        <button
          type="button"
          disabled={current <= 1}
          onClick={() => onPage(current - 1)}
          className={`${btn} text-slate-500 hover:bg-slate-100`}
          title="上一页"
        >
          ‹
        </button>
        {slots.map((s, i) =>
          s === "…" ? (
            <span key={`gap-${i}`} className="px-1 text-slate-300">
              …
            </span>
          ) : (
            <button
              key={s}
              type="button"
              onClick={() => onPage(s)}
              className={`${btn} ${
                s === current
                  ? "bg-blue-500 text-white shadow-sm"
                  : "text-slate-500 hover:bg-slate-100"
              }`}
            >
              {s}
            </button>
          )
        )}
        <button
          type="button"
          disabled={current >= pages}
          onClick={() => onPage(current + 1)}
          className={`${btn} text-slate-500 hover:bg-slate-100`}
          title="下一页"
        >
          ›
        </button>
        <button
          type="button"
          disabled={current >= pages}
          onClick={() => onPage(pages)}
          className={`${btn} text-slate-500 hover:bg-slate-100`}
          title="末页"
        >
          »
        </button>
        <span className="ml-1.5 text-[11px] text-slate-400 whitespace-nowrap">
          第 {current} / {pages} 页
        </span>
      </div>
    </div>
  );
}
