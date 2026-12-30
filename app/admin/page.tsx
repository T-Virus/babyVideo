"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CATEGORIES,
  getCategory,
  coverOf,
  fmtDuration,
  videoKindLabel,
  type Collection,
  type Episode,
  type Zone,
} from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { apiJson, apiRequest } from "@/lib/client-api";
import { Cover } from "@/components/Cover";
import { Pagination } from "@/components/pagination";
import { CollectionForm, EpisodeForm } from "@/components/admin-forms";
import { BulkImportModal } from "@/components/bulk-import";
import { SelectMenu } from "@/components/select-menu";
import { AdminGate, ParentPinPanel } from "@/components/admin-gate";
import { ParentPinGate } from "@/components/parent-pin-gate";
import { VideoPreviewModal } from "@/components/video-preview";
import { AppReleasePanel } from "@/components/app-releases";
import { Modal } from "@/components/modal";
import { useParentAuth } from "@/lib/parent-auth";

const ZONE_COLOR: Record<Zone, string> = {
  启蒙: "#2E8B62",
  探索: "#2F80ED",
  进阶: "#6A5AE0",
  成长: "#B45309",
};

type ConfirmState = {
  title: string;
  desc: string;
  detail?: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
} | null;

function Checkbox({
  checked,
  indeterminate,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = Boolean(indeterminate) && !checked;
  }, [indeterminate, checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={ariaLabel}
      className="w-4 h-4 rounded border-slate-300 accent-blue-500 cursor-pointer align-middle"
    />
  );
}

function HeaderMenu({
  onParentPin,
  onLogout,
}: {
  onParentPin: () => void;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const [dailyUsedSec, setDailyUsedSec] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetHint, setResetHint] = useState("");
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmReset(false);
    setResetHint("");
    void apiRequest<{ dailyUsedSec: number }>("/api/settings", { cache: "no-store" })
      .then((s) => setDailyUsedSec(s.dailyUsedSec))
      .catch(() => setDailyUsedSec(null));
  }, [open]);

  const doResetDaily = async () => {
    setResetting(true);
    setResetHint("");
    try {
      const s = await apiRequest<{ dailyUsedSec: number }>(
        "/api/settings",
        apiJson("PATCH", { resetDailyUsage: true })
      );
      setDailyUsedSec(s.dailyUsedSec);
      setConfirmReset(false);
      setResetHint("✓ 今日时长已重置");
    } catch {
      setResetHint("⚠️ 重置失败，请重试");
    } finally {
      setResetting(false);
    }
  };

  const syncPos = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) });
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: Event) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", syncPos);
    window.addEventListener("scroll", syncPos, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", syncPos);
      window.removeEventListener("scroll", syncPos, true);
    };
  }, [open]);

  const itemCls =
    "flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap";

  return (
    <div className="ml-auto shrink-0 relative">
      <button
        ref={btnRef}
        type="button"
        aria-label="更多入口"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          if (!open) syncPos();
          setOpen((v) => !v);
        }}
        className={`h-9 w-9 rounded-xl border flex items-center justify-center transition ${
          open
            ? "bg-orange-50 border-orange-200 text-orange-500"
            : "border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
        }`}
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          style={{ top: pos.top, right: pos.right }}
          className="fixed z-50 w-44 bg-white rounded-2xl border border-slate-200/90 shadow-[0_12px_32px_rgba(15,23,42,0.14)] p-1.5 animate-fade"
        >
          <div className="flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-bold text-emerald-600 whitespace-nowrap">
            <span>🔑</span>
            <span>后台已授权</span>
          </div>
          <div className="h-px bg-slate-100 my-1" />
          <Link
            role="menuitem"
            href="/download"
            target="_blank"
            onClick={() => setOpen(false)}
            className={`${itemCls} text-slate-600 hover:bg-slate-50`}
          >
            <span>📲</span>
            <span>下载页</span>
          </Link>
          <Link
            role="menuitem"
            href="/"
            onClick={() => setOpen(false)}
            className={`${itemCls} text-slate-600 hover:bg-slate-50`}
          >
            <span>←</span>
            <span>儿童端</span>
          </Link>
          <div className="h-px bg-slate-100 my-1" />
          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 whitespace-nowrap">
            今日已看{" "}
            {dailyUsedSec === null ? "…" : `${Math.floor(dailyUsedSec / 60)} 分钟`}
          </div>
          {confirmReset ? (
            <div className="px-2 py-1.5 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-600">确定清零今日观看时长？</div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 h-7 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-500 hover:bg-slate-200"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void doResetDaily()}
                  className="flex-1 h-7 rounded-lg bg-orange-500 text-[11px] font-bold text-white hover:bg-orange-600 disabled:opacity-50"
                >
                  {resetting ? "重置中…" : "确认重置"}
                </button>
              </div>
            </div>
          ) : (
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setResetHint("");
                setConfirmReset(true);
              }}
              className={`${itemCls} w-full text-left text-slate-600 hover:bg-slate-50`}
            >
              <span>🔄</span>
              <span>重置今日时长</span>
            </button>
          )}
          {resetHint && (
            <div className="px-2.5 py-1 text-[11px] font-bold text-emerald-600">
              {resetHint}
            </div>
          )}
          <div className="h-px bg-slate-100 my-1" />
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              onParentPin();
            }}
            className={`${itemCls} w-full text-left text-slate-600 hover:bg-slate-50`}
          >
            <span>🔑</span>
            <span>访问密码</span>
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className={`${itemCls} w-full text-left text-rose-500 hover:bg-rose-50`}
          >
            <span>🚪</span>
            <span>退出</span>
          </button>
        </div>
      )}
    </div>
  );
}

function AdminConsole() {
  const {
    collections,
    episodes,
    error,
    refresh,
    createCollection,
    updateCollection,
    deleteCollection,
    createEpisode,
    updateEpisode,
    deleteEpisode,
    episodesOf,
    boundCountOf,
  } = useContent();
  const { logout } = useParentAuth();
  const [showParentPin, setShowParentPin] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  const [activeCat, setActiveCat] = useState<string>("all");
  const [view, setView] = useState<"content" | "apps">("content");
  const [tab, setTab] = useState<"collections" | "episodes">("collections");
  const [q, setQ] = useState("");
  const [collectionFilter, setCollectionFilter] = useState<string>("all");
  const [colForm, setColForm] = useState<{
    open: boolean;
    initial?: Collection | null;
  }>({ open: false });
  const [epForm, setEpForm] = useState<{
    open: boolean;
    initial?: Episode | null;
    defaultCollectionId?: string;
    defaultNo?: number;
    autoFocusVideo?: boolean;
  }>({ open: false });

  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [previewEp, setPreviewEp] = useState<Episode | null>(null);
  const [apiError, setApiError] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  const runApi = (fn: () => Promise<unknown>, onDone?: () => void) => {
    fn()
      .then(() => {
        setApiError("");
        onDone?.();
      })
      .catch((e) => setApiError(e instanceof Error ? e.message : "操作失败，请重试"));
  };

  const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (text: string) => {
    const s = text.toLowerCase();
    return tokens.every((t) => s.includes(t));
  };

  const catCollections = useMemo(
    () =>
      activeCat === "all"
        ? collections
        : collections.filter((c) => c.cat.includes(activeCat)),
    [activeCat, collections]
  );

  const collectionOptions = useMemo(
    () => [
      { value: "all", label: "全部合集", hint: `${collections.length} 个` },
      ...collections.map((c) => ({
        value: c.id,
        label: c.title,
        emoji: c.emoji,
        hint: `${episodesOf(c.id).length} 集`,
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [collections, episodes]
  );

  const visibleCollections = useMemo(
    () =>
      catCollections.filter((c) => {
        if (collectionFilter !== "all" && c.id !== collectionFilter) return false;
        if (tokens.length === 0) return true;
        const catNames = c.cat
          .map((id) => getCategory(id))
          .filter(Boolean)
          .map((cat) => `${cat!.emoji} ${cat!.name}`)
          .join(" ");
        const epsText = episodesOf(c.id)
          .map(
            (e) =>
              `第${e.no}集 ${e.title} ${e.videoUrl ?? e.file ?? ""} ${
                e.videoUrl ? videoKindLabel(e.videoKind, e.videoPlatform) : ""
              }`
          )
          .join(" ");
        return hit(
          [
            c.title,
            c.desc,
            catNames,
            c.zones.join(" "),
            `${c.minAge} ${c.maxAge} 月`,
            c.cover ? "已上传封面" : "默认封面",
            epsText,
          ].join(" ")
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catCollections, collectionFilter, episodes, q]
  );

  const visibleEpisodes = useMemo(
    () =>
      episodes.filter((e) => {
        const c = collections.find((x) => x.id === e.collectionId);
        if (activeCat !== "all" && !c?.cat.includes(activeCat)) return false;
        if (collectionFilter !== "all" && e.collectionId !== collectionFilter)
          return false;
        const canPlay = Boolean(e.file && e.playable);
        if (tokens.length === 0) return true;
        return hit(
          [
            `第${e.no}集`,
            `第 ${e.no} 集`,
            e.title,
            c?.title ?? "",
            c?.emoji ?? "",
            e.file ?? "",
            e.videoUrl ?? "",
            e.videoUrl ? videoKindLabel(e.videoKind, e.videoPlatform) : "",
            e.pace,
            canPlay ? "已绑定" : "待绑定",
          ].join(" ")
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCat, collectionFilter, collections, episodes, q]
  );

  const filtered = tab === "collections" ? visibleCollections : visibleEpisodes;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const pageAllSelected =
    pageItems.length > 0 && pageItems.every((it) => selectedIds.has(it.id));
  const pageSomeSelected = pageItems.some((it) => selectedIds.has(it.id));
  const hasFilter =
    q.trim() !== "" || activeCat !== "all" || collectionFilter !== "all";

  // 切换视图、筛选条件或每页条数时回到第一页并清空勾选，避免误删隐藏条目
  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [tab, q, activeCat, collectionFilter, pageSize]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (pageAllSelected) pageItems.forEach((it) => next.delete(it.id));
      else pageItems.forEach((it) => next.add(it.id));
      return next;
    });
  };

  const onBatchDelete = () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    const isCol = tab === "collections";
    const idSet = new Set(ids);
    const affectedEps = isCol
      ? episodes.filter((e) => idSet.has(e.collectionId)).length
      : 0;
    setConfirmState({
      title: `批量删除${isCol ? "合集" : "分集"}`,
      desc: `确定删除已选中的 ${ids.length} 个${isCol ? "合集" : "分集"}吗？`,
      detail: isCol
        ? `其下 ${affectedEps} 个分集及已绑定的视频信息会一并删除，删除后不可恢复。`
        : "已绑定的视频信息（本地文件或外链配置）会一并移除，删除后不可恢复。",
      confirmLabel: `确认删除 ${ids.length} 项`,
      danger: true,
      onConfirm: () =>
        runApi(async () => {
          await apiRequest(
            "/api/admin/batch-delete",
            apiJson("POST", {
              type: isCol ? "collections" : "episodes",
              ids,
            })
          );
          await refresh();
          setSelectedIds(new Set());
        }),
    });
  };

  const clearFilters = () => {
    setQ("");
    setActiveCat("all");
    setCollectionFilter("all");
  };

  const switchTab = (next: "collections" | "episodes") => {
    setTab(next);
  };

  const openAddEpisode = (collectionId?: string) => {
    if (collections.length === 0) {
      setConfirmState({
        title: "请先新建合集",
        desc: "分集必须归属于某个合集，请先创建一个合集，再为它添加分集视频。",
        confirmLabel: "去新建合集",
        onConfirm: () => setColForm({ open: true }),
      });
      return;
    }
    const cid =
      collectionId ||
      (collectionFilter !== "all" ? collectionFilter : "") ||
      visibleCollections[0]?.id ||
      collections[0]?.id;
    const nextNo = cid
      ? episodesOf(cid).reduce((max, e) => Math.max(max, e.no), 0) + 1
      : 1;
    setEpForm({ open: true, defaultCollectionId: cid, defaultNo: nextNo });
  };

  const onDeleteCollection = (c: Collection) => {
    const n = episodesOf(c.id).length;
    setConfirmState({
      title: "删除合集",
      desc: `确定删除合集「${c.title}」吗？`,
      detail:
        n > 0
          ? `其下 ${n} 个分集及已绑定的视频信息会一并删除，删除后不可恢复。`
          : "删除后不可恢复。",
      confirmLabel: "确认删除",
      danger: true,
      onConfirm: () => runApi(() => deleteCollection(c.id)),
    });
  };

  const onDeleteEpisode = (e: Episode) => {
    setConfirmState({
      title: "删除分集",
      desc: `确定删除「第 ${e.no} 集 · ${e.title}」吗？`,
      detail: "已绑定的视频信息（本地文件或外链配置）会一并移除，删除后不可恢复。",
      confirmLabel: "确认删除",
      danger: true,
      onConfirm: () => runApi(() => deleteEpisode(e.id)),
    });
  };

  return (
    <main className="admin-shell bg-[#f4f6fa] text-slate-700">
      {(apiError || error) && (
        <div className="shrink-0 bg-red-50 border-b border-red-200 text-red-600 text-xs font-bold px-4 py-2 flex items-center gap-2">
          <span>⚠️ {apiError || error}</span>
          <button onClick={() => { setApiError(""); void refresh(); }} className="ml-auto underline">
            重试
          </button>
        </div>
      )}
      {/* 固定头部横条 */}
      <header className="shrink-0 h-14 sm:h-16 bg-white border-b border-slate-200/80 px-3 sm:px-5 flex items-center gap-2 sm:gap-3 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-400 to-amber-500 flex items-center justify-center text-lg">
            🎬
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-800 leading-tight">
              宝宝动画
            </h1>
            <p className="text-[11px] text-slate-400 leading-tight">
              内容管理后台
            </p>
          </div>
        </div>

        {/* 顶部视图切换：内容管理 / 应用下载与在线更新 */}
        <div className="flex items-center bg-slate-100/90 p-1 rounded-xl shrink-0 ml-1 sm:ml-3">
          <button
            type="button"
            onClick={() => setView("content")}
            className={`h-8 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition whitespace-nowrap ${
              view === "content"
                ? "bg-white text-orange-500 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🎬 内容管理
          </button>
          <button
            type="button"
            onClick={() => setView("apps")}
            className={`h-8 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition whitespace-nowrap ${
              view === "apps"
                ? "bg-white text-blue-500 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            📱 应用下载
          </button>
        </div>

        <HeaderMenu
          onParentPin={() => setShowParentPin(true)}
          onLogout={() => void logout()}
        />
      </header>

      {/* 主体：窄屏横向分类 chips + 内容全宽；桌面左侧分类固定 + 右侧内容自适应高度、内部滚动 */}
      {view === "apps" ? (
        <AppReleasePanel />
      ) : (
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 sm:gap-4 px-3 sm:px-5 py-3 sm:py-4 overflow-hidden">
        {/* 分类筛选：窄屏横向滚动 chips，桌面固定列 */}
        <aside className="shrink-0 lg:w-52 lg:overflow-y-auto [&::-webkit-scrollbar]:hidden">
          <div className="bg-white rounded-2xl border border-slate-200/70 p-2 lg:p-3">
            <div className="hidden lg:flex items-center justify-between px-2 pb-2 mb-1 border-b border-slate-100">
              <span className="text-xs font-extrabold text-slate-500">
                分类筛选
              </span>
              <span className="text-[11px] text-slate-300">
                {CATEGORIES.length} 类
              </span>
            </div>
            <div className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible [&::-webkit-scrollbar]:hidden">
              <CatButton
                emoji="🗂️"
                name="全部分类"
                count={collections.length}
                active={activeCat === "all"}
                onClick={() => setActiveCat("all")}
              />
              {CATEGORIES.map((c) => {
                const n = collections.filter((col) =>
                  col.cat.includes(c.id)
                ).length;
                return (
                  <CatButton
                    key={c.id}
                    emoji={c.emoji}
                    name={c.name}
                    count={n}
                    color={c.color}
                    active={activeCat === c.id}
                    onClick={() => setActiveCat(c.id)}
                  />
                );
              })}
            </div>
          </div>
        </aside>

        {/* 内容与列表：上方工具栏/结果条固定，仅列表行在内部滚动 */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
            <div className="bg-white rounded-2xl border border-slate-200/70 flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* 工具栏（固定）：上排视图与添加入口，下排筛选条 */}
              <div className="shrink-0 p-3 sm:p-4 border-b border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
                    <button
                      onClick={() => switchTab("collections")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        tab === "collections"
                          ? "bg-white text-orange-500 shadow-sm"
                          : "text-slate-500 hover:text-slate-700"
                      }`}
                    >
                      合集管理
                      <span className="ml-1 opacity-60">
                        {visibleCollections.length}
                      </span>
                    </button>
                    <button
                      onClick={() => switchTab("episodes")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        tab === "episodes"
                          ? "bg-white text-blue-500 shadow-sm"
                          : "text-slate-500 hover:text-slate-700"
                      }`}
                    >
                      分集列表
                      <span className="ml-1 opacity-60">
                        {visibleEpisodes.length}
                      </span>
                    </button>
                  </div>

                  {/* 添加与导入入口：贴近当前列表 */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <button
                      onClick={() => setColForm({ open: true })}
                      className="h-9 px-3 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 shadow-sm transition whitespace-nowrap"
                      title="先创建合集"
                    >
                      ＋ 新建合集
                    </button>
                    <button
                      onClick={() => openAddEpisode()}
                      className="h-9 px-3 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600 shadow-sm transition whitespace-nowrap"
                      title="为合集添加分集视频"
                    >
                      ＋ 添加分集
                    </button>
                    <button
                      onClick={() => setShowBulkImport(true)}
                      className="h-9 px-3 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 shadow-sm transition whitespace-nowrap"
                      title="粘贴页面 HTML 批量提取链接并录入"
                    >
                      📥 批量导入
                    </button>
                  </div>
                </div>

                {/* 筛选条：合集筛选在搜索框左侧，无绑定状态筛选 */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50/80 border border-slate-100 p-2">
                  {/* 合集下拉筛选 */}
                  <SelectMenu
                    value={collectionFilter}
                    onChange={(v) => {
                      setCollectionFilter(v);
                      const target = collections.find((c) => c.id === v);
                      if (target && activeCat !== "all" && !target.cat.includes(activeCat)) {
                        setActiveCat("all");
                      }
                    }}
                    options={collectionOptions}
                    placeholder="全部合集"
                    icon="📂"
                    ariaLabel="按合集筛选"
                    minWidth={240}
                    className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:border-blue-300 min-w-[140px] max-w-[220px]"
                  />

                  <div className="relative flex-1 min-w-[180px] sm:min-w-[220px]">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">
                      🔍
                    </span>
                    <input
                      ref={searchRef}
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setQ("");
                      }}
                      placeholder={
                        tab === "collections"
                          ? "搜索合集标题、简介、分类、分集…"
                          : "搜索分集标题、所属合集、文件名…"
                      }
                      className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition"
                    />
                    {q && (
                      <button
                        onClick={() => {
                          setQ("");
                          searchRef.current?.focus();
                        }}
                        title="清空搜索"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-200 text-slate-500 text-[10px] hover:bg-slate-300"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {hasFilter && (
                    <button
                      onClick={clearFilters}
                      className="h-9 px-2.5 rounded-xl text-xs font-bold text-orange-500 hover:bg-orange-50 whitespace-nowrap"
                    >
                      ✕ 清空筛选
                    </button>
                  )}
                </div>
              </div>

              {/* 结果提示条（固定） */}
              <div className="shrink-0 px-4 py-2 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-400 flex-wrap">
                <span>
                  共 <b className="text-slate-600">{filtered.length}</b> 条结果
                  {activeCat !== "all" && (
                    <> · 分类「{getCategory(activeCat)?.name}」</>
                  )}
                  {collectionFilter !== "all" && (
                    <>
                      {" · 合集「"}
                      {collections.find((c) => c.id === collectionFilter)?.title}
                      {"」"}
                    </>
                  )}
                  {q.trim() && <> · 关键词「{q.trim()}」</>}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {filtered.length > 0 && (
                    <button
                      onClick={toggleSelectPage}
                      className="h-8 px-2.5 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-200/70 transition whitespace-nowrap"
                    >
                      {pageAllSelected ? "取消本页全选" : "全选本页"}
                    </button>
                  )}
                  {selectedIds.size > 0 && (
                    <>
                      <span className="px-2 py-1 rounded-lg bg-blue-50 text-blue-600 font-bold whitespace-nowrap">
                        已选 {selectedIds.size} 项
                      </span>
                      <button
                        onClick={onBatchDelete}
                        className="h-8 px-3 rounded-lg bg-red-500 text-white text-xs font-bold hover:bg-red-600 transition whitespace-nowrap"
                      >
                        🗑️ 批量删除
                      </button>
                      <button
                        onClick={() => setSelectedIds(new Set())}
                        className="h-8 px-2 rounded-lg text-xs font-bold text-slate-400 hover:text-slate-600 whitespace-nowrap"
                      >
                        清空选择
                      </button>
                    </>
                  )}
                  <span className="hidden xl:inline">
                    {tab === "collections"
                      ? "点击「加集」为合集添加分集视频"
                      : "点击「绑定视频」上传本地文件或接入外链"}
                  </span>
                </div>
              </div>

              {/* 列表滚动区：仅列表行滚动，上方工具栏与表头保持固定 */}
              <div className="flex-1 min-h-0 overflow-auto overscroll-contain">
              {/* 列表：大屏表格 / 窄屏卡片自适应 */}
              <div className="hidden lg:block">
                {tab === "collections" ? (
                  <table className="w-full text-sm min-w-[780px]">
                    <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_#f1f5f9]">
                      <tr className="text-left text-[11px] text-slate-400 bg-white border-b border-slate-100">
                        <th className="px-3 py-3 w-10">
                          <Checkbox
                            checked={pageAllSelected}
                            indeterminate={pageSomeSelected}
                            onChange={toggleSelectPage}
                            ariaLabel="全选本页合集"
                          />
                        </th>
                        <th className="px-4 py-3 font-bold">封面 / 合集</th>
                        <th className="px-4 py-3 font-bold">分类</th>
                        <th className="px-4 py-3 font-bold">分区</th>
                        <th className="px-4 py-3 font-bold">月龄</th>
                        <th className="px-4 py-3 font-bold">集数 / 绑定</th>
                        <th className="px-4 py-3 font-bold">封面来源</th>
                        <th className="px-4 py-3 font-bold text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(pageItems as Collection[]).map((c) => {
                        const eps = episodesOf(c.id);
                        const n = boundCountOf(c.id);
                        const checked = selectedIds.has(c.id);
                        return (
                          <tr
                            key={c.id}
                            className={`border-b border-slate-50 transition ${
                              checked ? "bg-blue-50/70" : "hover:bg-orange-50/30"
                            }`}
                          >
                            <td className="px-3 py-3">
                              <Checkbox
                                checked={checked}
                                onChange={() => toggleSelect(c.id)}
                                ariaLabel={`选择合集 ${c.title}`}
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`${
                                    c.orientation === "portrait" ? "w-11" : "w-[72px]"
                                  } shrink-0 rounded-lg overflow-hidden border border-slate-100`}
                                >
                                  <Cover spec={c} orientation={c.orientation} emojiSize="text-xl" />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-800">
                                    <Highlight text={c.title} q={q} />
                                  </div>
                                  <div className="text-xs text-slate-400 line-clamp-1 max-w-[220px] mt-0.5">
                                    <Highlight text={c.desc} q={q} />
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {c.cat.map((cid) => {
                                  const cat = getCategory(cid)!;
                                  return (
                                    <span
                                      key={cid}
                                      className="px-1.5 py-0.5 rounded text-[11px] font-bold text-white whitespace-nowrap"
                                      style={{ background: cat.color }}
                                    >
                                      {cat.emoji} {cat.name}
                                    </span>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {c.zones.map((z) => (
                                  <span
                                    key={z}
                                    className="px-1.5 py-0.5 rounded text-[11px] font-bold whitespace-nowrap"
                                    style={{
                                      color: ZONE_COLOR[z],
                                      background: `${ZONE_COLOR[z]}1a`,
                                    }}
                                  >
                                    {z}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                              {c.minAge}~{c.maxAge} 月
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="font-bold text-slate-700">
                                {eps.length} 集
                              </div>
                              <div className="w-20 h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-emerald-400"
                                  style={{
                                    width: `${
                                      eps.length
                                        ? Math.round((n / eps.length) * 100)
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                已绑 {n}/{eps.length}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                              {c.cover ? (
                                <span className="text-emerald-600">🖼️ 已上传</span>
                              ) : (
                                "默认封面"
                              )}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() =>
                                    setEpForm({
                                      open: true,
                                      defaultCollectionId: c.id,
                                      defaultNo: eps.length + 1,
                                    })
                                  }
                                  className="h-8 px-2.5 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs hover:bg-blue-100 transition"
                                >
                                  ＋ 加集
                                </button>
                                <button
                                  onClick={() =>
                                    setColForm({ open: true, initial: c })
                                  }
                                  className="h-8 px-2.5 rounded-lg border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 transition"
                                >
                                  编辑
                                </button>
                                <button
                                  onClick={() => onDeleteCollection(c)}
                                  className="h-8 px-2.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 font-bold text-xs transition"
                                >
                                  删除
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-sm min-w-[760px]">
                    <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_#f1f5f9]">
                      <tr className="text-left text-[11px] text-slate-400 bg-white border-b border-slate-100">
                        <th className="px-3 py-3 w-10">
                          <Checkbox
                            checked={pageAllSelected}
                            indeterminate={pageSomeSelected}
                            onChange={toggleSelectPage}
                            ariaLabel="全选本页分集"
                          />
                        </th>
                        <th className="px-4 py-3 font-bold">封面 / 分集</th>
                        <th className="px-4 py-3 font-bold">所属合集</th>
                        <th className="px-4 py-3 font-bold">时长</th>
                        <th className="px-4 py-3 font-bold">节奏</th>
                        <th className="px-4 py-3 font-bold">状态</th>
                        <th className="px-4 py-3 font-bold text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(pageItems as Episode[]).map((e) => {
                        const c = collections.find(
                          (x) => x.id === e.collectionId
                        );
                        if (!c) return null;
                        const canPlay = Boolean(e.file && e.playable);
                        const checked = selectedIds.has(e.id);
                        return (
                          <tr
                            key={e.id}
                            className={`border-b border-slate-50 transition ${
                              checked
                                ? "bg-blue-50/70"
                                : canPlay
                                ? "hover:bg-blue-50/30"
                                : "bg-amber-50/20 hover:bg-amber-50/50"
                            }`}
                          >
                            <td className="px-3 py-3">
                              <Checkbox
                                checked={checked}
                                onChange={() => toggleSelect(e.id)}
                                ariaLabel={`选择第 ${e.no} 集 ${e.title}`}
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <button
                                  onClick={() => setPreviewEp(e)}
                                  title="多尺寸预览"
                                  className={`${
                                    (e.orientation || c.orientation) === "portrait"
                                      ? "w-11"
                                      : "w-[72px]"
                                  } shrink-0 rounded-lg overflow-hidden border border-slate-100 hover:ring-2 hover:ring-blue-300 transition`}
                                >
                                  <Cover
                                    spec={coverOf(c, e)}
                                    fallbackCover={c.cover}
                                    orientation={e.orientation || c.orientation}
                                    emojiSize="text-xl"
                                  />
                                </button>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-800">
                                    第 {e.no} 集 ·{" "}
                                    <Highlight text={e.title} q={q} />
                                  </div>
                                  <div
                                    className="text-xs text-slate-400 truncate max-w-[200px] mt-0.5"
                                    title={e.videoUrl || e.file || undefined}
                                  >
                                    {e.videoUrl ? (
                                      <>
                                        <span className="text-blue-500 font-bold">
                                          🔗 {videoKindLabel(e.videoKind, e.videoPlatform)}
                                        </span>
                                        {" · "}
                                        <Highlight text={e.videoUrl} q={q} />
                                      </>
                                    ) : e.file ? (
                                      <Highlight text={e.file} q={q} />
                                    ) : (
                                      "未绑定视频"
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold whitespace-nowrap">
                                {c.emoji} <Highlight text={c.title} q={q} />
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                              {canPlay ? fmtDuration(e.duration) : "—"}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`text-xs font-bold ${
                                  e.pace === "正常"
                                    ? "text-slate-400"
                                    : "text-blue-500"
                                }`}
                              >
                                {e.pace}
                                {(e.orientation || c.orientation) ===
                                  "portrait" && (
                                  <span className="ml-1 text-purple-500">· 竖屏</span>
                                )}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1 flex-wrap">
                                {canPlay ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[11px] font-bold">
                                    ● 已绑定
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-600 text-[11px] font-bold">
                                    ○ 待绑定
                                  </span>
                                )}
                                {e.videoUrl && (
                                  <span
                                    className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 text-[11px] font-bold"
                                    title={e.videoUrl}
                                  >
                                    🔗 外链
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {!canPlay && (
                                  <button
                                    onClick={() =>
                                      setEpForm({
                                        open: true,
                                        initial: e,
                                        autoFocusVideo: true,
                                      })
                                    }
                                    className="h-8 px-2.5 rounded-lg bg-blue-500 text-white font-bold text-xs hover:bg-blue-600 transition"
                                  >
                                    ＋ 绑定视频
                                  </button>
                                )}
                                <button
                                  onClick={() => setPreviewEp(e)}
                                  className="h-8 px-2.5 rounded-lg bg-slate-100 text-slate-600 font-bold text-xs hover:bg-slate-200 transition"
                                  title="按手机 / 平板 / 横屏预览"
                                >
                                  ▶ 预览
                                </button>
                                <button
                                  onClick={() =>
                                    setEpForm({ open: true, initial: e })
                                  }
                                  className="h-8 px-2.5 rounded-lg border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 transition"
                                >
                                  编辑
                                </button>
                                <button
                                  onClick={() => onDeleteEpisode(e)}
                                  className="h-8 px-2.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 font-bold text-xs transition"
                                >
                                  删除
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* 窄屏卡片列表：320px ~ 1023px 自适应，无需横向滚动 */}
              <div className="lg:hidden p-3 space-y-3">
                {tab === "collections"
                  ? (pageItems as Collection[]).map((c) => {
                      const eps = episodesOf(c.id);
                      const n = boundCountOf(c.id);
                      const checked = selectedIds.has(c.id);
                      return (
                        <div
                          key={c.id}
                          className={`rounded-xl border p-3 ${
                            checked
                              ? "border-blue-300 bg-blue-50/60"
                              : "border-slate-200/80 bg-white"
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <Checkbox
                              checked={checked}
                              onChange={() => toggleSelect(c.id)}
                              ariaLabel={`选择合集 ${c.title}`}
                            />
                            <div
                              className={`${
                                c.orientation === "portrait" ? "w-14" : "w-24"
                              } shrink-0 rounded-lg overflow-hidden border border-slate-100`}
                            >
                              <Cover
                                spec={c}
                                orientation={c.orientation}
                                emojiSize="text-2xl"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="font-bold text-sm text-slate-800 truncate">
                                <Highlight text={c.title} q={q} />
                              </div>
                              <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                                <Highlight text={c.desc} q={q} />
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {c.cat.map((cid) => {
                                  const cat = getCategory(cid)!;
                                  return (
                                    <span
                                      key={cid}
                                      className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                                      style={{ background: cat.color }}
                                    >
                                      {cat.emoji} {cat.name}
                                    </span>
                                  );
                                })}
                                {c.zones.map((z) => (
                                  <span
                                    key={z}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                                    style={{
                                      color: ZONE_COLOR[z],
                                      background: `${ZONE_COLOR[z]}1a`,
                                    }}
                                  >
                                    {z}
                                  </span>
                                ))}
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">
                                  {c.minAge}~{c.maxAge}月
                                </span>
                                {c.orientation === "portrait" && (
                                  <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-500 text-[10px] font-bold">
                                    竖屏
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-bold">{eps.length} 集</span>
                            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-400"
                                style={{
                                  width: `${
                                    eps.length
                                      ? Math.round((n / eps.length) * 100)
                                      : 0
                                  }%`,
                                }}
                              />
                            </div>
                            <span>已绑 {n}/{eps.length}</span>
                          </div>
                          <div className="mt-2.5 flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                setEpForm({
                                  open: true,
                                  defaultCollectionId: c.id,
                                  defaultNo: eps.length + 1,
                                })
                              }
                              className="h-8 px-2.5 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs"
                            >
                              ＋ 加集
                            </button>
                            <button
                              onClick={() =>
                                setColForm({ open: true, initial: c })
                              }
                              className="h-8 px-2.5 rounded-lg border border-slate-200 text-slate-600 font-bold text-xs"
                            >
                              编辑
                            </button>
                            <button
                              onClick={() => onDeleteCollection(c)}
                              className="h-8 px-2.5 ml-auto rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 font-bold text-xs"
                            >
                              删除
                            </button>
                          </div>
                        </div>
                      );
                    })
                  : (pageItems as Episode[]).map((e) => {
                      const c = collections.find((x) => x.id === e.collectionId);
                      if (!c) return null;
                      const canPlay = Boolean(e.file && e.playable);
                      const checked = selectedIds.has(e.id);
                      return (
                        <div
                          key={e.id}
                          className={`rounded-xl border p-3 ${
                            checked
                              ? "border-blue-300 bg-blue-50/60"
                              : canPlay
                              ? "border-slate-200/80 bg-white"
                              : "border-amber-200 bg-amber-50/40"
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <Checkbox
                              checked={checked}
                              onChange={() => toggleSelect(e.id)}
                              ariaLabel={`选择第 ${e.no} 集 ${e.title}`}
                            />
                            <button
                              onClick={() => setPreviewEp(e)}
                              title="多尺寸预览"
                              className={`${
                                (e.orientation || c.orientation) === "portrait"
                                  ? "w-14"
                                  : "w-24"
                              } shrink-0 rounded-lg overflow-hidden border border-slate-100 hover:ring-2 hover:ring-blue-300 transition`}
                            >
                              <Cover
                                spec={coverOf(c, e)}
                                fallbackCover={c.cover}
                                orientation={e.orientation || c.orientation}
                                emojiSize="text-2xl"
                              />
                            </button>
                            <div className="flex-1 min-w-0">
                              <div className="font-bold text-sm text-slate-800 line-clamp-2">
                                第 {e.no} 集 · <Highlight text={e.title} q={q} />
                              </div>
                              <div
                                className="text-[11px] text-slate-400 truncate mt-0.5"
                                title={e.videoUrl || e.file || undefined}
                              >
                                {e.videoUrl ? (
                                  <>
                                    <span className="text-blue-500 font-bold">
                                      🔗 {videoKindLabel(e.videoKind, e.videoPlatform)}
                                    </span>
                                    {" · "}
                                    <Highlight text={e.videoUrl} q={q} />
                                  </>
                                ) : e.file ? (
                                  <Highlight text={e.file} q={q} />
                                ) : (
                                  "未绑定视频"
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                  {c.emoji} <Highlight text={c.title} q={q} />
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">
                                  {canPlay ? fmtDuration(e.duration) : "—"}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">
                                  {e.pace}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    canPlay
                                      ? "bg-emerald-50 text-emerald-600"
                                      : "bg-amber-100 text-amber-600"
                                  }`}
                                >
                                  {canPlay ? "已绑定" : "待绑定"}
                                </span>
                                {e.videoUrl && (
                                  <span
                                    className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 text-[10px] font-bold"
                                    title={e.videoUrl}
                                  >
                                    🔗 外链
                                  </span>
                                )}
                                {(e.orientation || c.orientation) ===
                                  "portrait" && (
                                  <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-500 text-[10px] font-bold">
                                    竖屏
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="mt-2.5 flex items-center gap-1.5">
                            {!canPlay && (
                              <button
                                onClick={() =>
                                  setEpForm({
                                    open: true,
                                    initial: e,
                                    autoFocusVideo: true,
                                  })
                                }
                                className="h-8 px-2.5 rounded-lg bg-blue-500 text-white font-bold text-xs"
                              >
                                ＋ 绑定视频
                              </button>
                            )}
                            <button
                              onClick={() => setPreviewEp(e)}
                              className="h-8 px-2.5 rounded-lg bg-slate-100 text-slate-600 font-bold text-xs"
                            >
                              ▶ 预览
                            </button>
                            <button
                              onClick={() =>
                                setEpForm({ open: true, initial: e })
                              }
                              className="h-8 px-2.5 rounded-lg border border-slate-200 text-slate-600 font-bold text-xs"
                            >
                              编辑
                            </button>
                            <button
                              onClick={() => onDeleteEpisode(e)}
                              className="h-8 px-2.5 ml-auto rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 font-bold text-xs"
                            >
                              删除
                            </button>
                          </div>
                        </div>
                      );
                    })}
              </div>

              {/* 空状态：与儿童端 / 双端统一三步引导 */}
              {filtered.length === 0 && (
                <div className="text-center py-12 sm:py-16 px-4">
                  <div className="text-5xl mb-3">{hasFilter ? "🔍" : "📭"}</div>
                  <p className="text-base font-extrabold text-slate-600">
                    {hasFilter
                      ? "没有找到匹配的内容"
                      : tab === "collections"
                      ? "还没有合集"
                      : "还没有分集"}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-400 mt-1.5 max-w-sm mx-auto leading-relaxed">
                    {hasFilter
                      ? "试试换个关键词，或清空筛选条件"
                      : "请新建合集、添加分集并绑定视频（本地上传或视频外链），添加后儿童端自动显示。"}
                  </p>
                  {!hasFilter && tab === "collections" && collections.length === 0 && (
                    <div className="mt-4 flex items-center justify-center gap-2 text-[11px] font-bold text-slate-400 flex-wrap">
                      <span>① 新建合集</span>
                      <span>→</span>
                      <span>② 添加分集</span>
                      <span>→</span>
                      <span>③ 绑定视频</span>
                    </div>
                  )}
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    {hasFilter ? (
                      <button
                        onClick={clearFilters}
                        className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600"
                      >
                        清空筛选
                      </button>
                    ) : tab === "collections" ? (
                      <>
                        <button
                          onClick={() => setColForm({ open: true })}
                          className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600"
                        >
                          ＋ 新建合集
                        </button>
                        {collections.length > 0 && (
                          <button
                            onClick={() => openAddEpisode()}
                            className="px-4 py-2 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600"
                          >
                            ＋ 添加分集
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        onClick={() => openAddEpisode()}
                        className="px-4 py-2 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600"
                      >
                        ＋ 添加分集
                      </button>
                    )}
                  </div>
                </div>
              )}
              </div>

              <Pagination
                total={filtered.length}
                page={safePage}
                pageSize={pageSize}
                onPage={setPage}
                onPageSize={setPageSize}
              />
            </div>
          </section>
      </div>
      )}

      {showParentPin && <ParentPinPanel onClose={() => setShowParentPin(false)} />}

      {showBulkImport && (
        <BulkImportModal
          collections={collections}
          onClose={() => setShowBulkImport(false)}
          onImported={() => void refresh()}
        />
      )}

      {colForm.open && (
        <CollectionForm
          initial={colForm.initial}
          onClose={() => setColForm({ open: false })}
          onSubmit={(data) =>
            runApi(
              () =>
                colForm.initial
                  ? updateCollection(colForm.initial.id, data)
                  : createCollection(data),
              () => setColForm({ open: false })
            )
          }
        />
      )}

      {epForm.open && (
        <EpisodeForm
          initial={epForm.initial}
          collections={collections}
          defaultCollectionId={epForm.defaultCollectionId}
          defaultNo={epForm.defaultNo}
          autoFocusVideo={epForm.autoFocusVideo}
          onClose={() => setEpForm({ open: false })}
          onSubmit={(data) =>
            runApi(
              () =>
                epForm.initial
                  ? updateEpisode(epForm.initial.id, data)
                  : createEpisode(data),
              () => setEpForm({ open: false })
            )
          }
        />
      )}

      {confirmState && (
        <ConfirmDialog
          state={confirmState}
          onClose={() => setConfirmState(null)}
        />
      )}

      {previewEp &&
        (() => {
          const c = collections.find((x) => x.id === previewEp.collectionId);
          return c ? (
            <VideoPreviewModal
              episode={previewEp}
              collection={c}
              onClose={() => setPreviewEp(null)}
            />
          ) : null;
        })()}
    </main>
  );
}

function ConfirmDialog({
  state,
  onClose,
}: {
  state: NonNullable<ConfirmState>;
  onClose: () => void;
}) {
  const danger = state.danger !== false;

  return (
    <Modal
      size="sm"
      zIndex={70}
      backdrop="bg-slate-900/55 backdrop-blur-[2px]"
      panelClassName="rounded-2xl"
      contentClassName="p-6 pb-4 text-center"
      title={state.title}
      ariaLabel={state.title}
      onClose={onClose}
      footer={
        <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-10 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-bold hover:bg-slate-50 transition"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              state.onConfirm();
              onClose();
            }}
            className={`flex-1 h-10 rounded-xl text-white text-sm font-bold transition ${
              danger
                ? "bg-red-500 hover:bg-red-600"
                : "bg-orange-500 hover:bg-orange-600"
            }`}
          >
            {state.confirmLabel}
          </button>
        </div>
      }
    >
      <div
        className={`w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center text-2xl ${
          danger ? "bg-red-50 text-red-500" : "bg-orange-50 text-orange-500"
        }`}
      >
        {danger ? "🗑️" : "📁"}
      </div>
      <p className="text-sm text-slate-600 leading-relaxed">{state.desc}</p>
      {state.detail && (
        <p className="text-xs text-slate-400 mt-2 leading-relaxed">
          {state.detail}
        </p>
      )}
    </Modal>
  );
}

function CatButton({
  emoji,
  name,
  count,
  color,
  active,
  onClick,
}: {
  emoji: string;
  name: string;
  count: number;
  color?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 lg:shrink lg:w-full flex items-center gap-1.5 sm:gap-2 px-2.5 lg:px-3 py-2 rounded-xl text-left whitespace-nowrap transition ${
        active
          ? "bg-orange-50 text-orange-600 font-extrabold"
          : "text-slate-500 hover:bg-slate-50 font-medium"
      }`}
    >
      <span className="text-base leading-none shrink-0">{emoji}</span>
      <span className="text-[11px] sm:text-xs" style={!active && color ? { color } : undefined}>
        {name}
      </span>
      <span
        className={`ml-auto lg:ml-auto text-[11px] rounded-full px-1.5 py-0.5 ${
          active ? "bg-orange-100 text-orange-500" : "bg-slate-100 text-slate-400"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

export default function AdminPage() {
  return (
    <ParentPinGate mode="authorize">
      <AdminGate>
        <AdminConsole />
      </AdminGate>
    </ParentPinGate>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  const keys = q.trim().split(/\s+/).filter(Boolean);
  if (!keys.length || !text) return <>{text}</>;
  const escaped = keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const lower = new Set(keys.map((k) => k.toLowerCase()));
  return (
    <>
      {text.split(re).map((part, i) =>
        lower.has(part.toLowerCase()) ? (
          <mark
            key={i}
            className="bg-amber-200/80 text-slate-800 rounded px-0.5"
          >
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}
