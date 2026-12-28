"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CATEGORIES,
  getCategory,
  coverOf,
  fmtDuration,
  type Collection,
  type Episode,
  type Zone,
} from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { Cover } from "@/components/Cover";
import { CollectionForm, EpisodeForm } from "@/components/admin-forms";
import { AdminGate } from "@/components/admin-gate";

const ZONE_COLOR: Record<Zone, string> = {
  启蒙: "#1dd1a1",
  探索: "#ff9f43",
  进阶: "#54a0ff",
};

type BindFilter = "all" | "bound" | "pending";

type ConfirmState = {
  title: string;
  desc: string;
  detail?: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
} | null;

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
    resetDemo,
  } = useContent();

  const [activeCat, setActiveCat] = useState<string>("all");
  const [tab, setTab] = useState<"collections" | "episodes">("collections");
  const [q, setQ] = useState("");
  const [bindFilter, setBindFilter] = useState<BindFilter>("all");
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
  const [apiError, setApiError] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const runApi = (fn: () => Promise<unknown>, onDone?: () => void) => {
    fn()
      .then(() => {
        setApiError("");
        onDone?.();
      })
      .catch((e) => setApiError(e instanceof Error ? e.message : "操作失败，请重试"));
  };

  const bound = episodes.filter((e) => e.file && e.playable).length;
  const pending = episodes.length - bound;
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

  const visibleCollections = useMemo(
    () =>
      catCollections.filter((c) => {
        if (tokens.length === 0) return true;
        const catNames = c.cat
          .map((id) => getCategory(id))
          .filter(Boolean)
          .map((cat) => `${cat!.emoji} ${cat!.name}`)
          .join(" ");
        const epsText = episodesOf(c.id)
          .map((e) => `第${e.no}集 ${e.title} ${e.file ?? ""}`)
          .join(" ");
        return hit(
          [
            c.title,
            c.desc,
            catNames,
            c.zones.join(" "),
            `${c.minAge} ${c.maxAge} 月`,
            c.cover ? "已上传封面" : "内置演示封面",
            epsText,
          ].join(" ")
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catCollections, episodes, q]
  );

  const visibleEpisodes = useMemo(
    () =>
      episodes.filter((e) => {
        const c = collections.find((x) => x.id === e.collectionId);
        if (activeCat !== "all" && !c?.cat.includes(activeCat)) return false;
        const canPlay = Boolean(e.file && e.playable);
        if (bindFilter === "bound" && !canPlay) return false;
        if (bindFilter === "pending" && canPlay) return false;
        if (tokens.length === 0) return true;
        return hit(
          [
            `第${e.no}集`,
            `第 ${e.no} 集`,
            e.title,
            c?.title ?? "",
            c?.emoji ?? "",
            e.file ?? "",
            e.pace,
            canPlay ? "已绑定" : "待绑定",
          ].join(" ")
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCat, bindFilter, collections, episodes, q]
  );

  const filtered = tab === "collections" ? visibleCollections : visibleEpisodes;
  const hasFilter =
    q.trim() !== "" || activeCat !== "all" || bindFilter !== "all";

  const clearFilters = () => {
    setQ("");
    setActiveCat("all");
    setBindFilter("all");
  };

  const switchTab = (next: "collections" | "episodes") => {
    setTab(next);
    if (next === "collections") setBindFilter("all");
  };

  const jumpTo = (kind: BindFilter) => {
    setTab("episodes");
    setBindFilter(kind);
    setActiveCat("all");
    setQ("");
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
    const cid = collectionId || visibleCollections[0]?.id || collections[0]?.id;
    const nextNo = cid ? episodesOf(cid).length + 1 : 1;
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
      detail: "已绑定的本地视频信息会一并移除，删除后不可恢复。",
      confirmLabel: "确认删除",
      danger: true,
      onConfirm: () => runApi(() => deleteEpisode(e.id)),
    });
  };

  const onResetDemo = () => {
    setConfirmState({
      title: "恢复演示数据",
      desc: "确定恢复为初始演示数据吗？",
      detail: "新建的合集、分集及封面修改将被清除，且不可恢复。",
      confirmLabel: "确认恢复",
      danger: true,
      onConfirm: () => runApi(() => resetDemo()),
    });
  };

  return (
    <main className="min-h-screen bg-[#f4f6fa] text-slate-700">
      {(apiError || error) && (
        <div className="bg-red-50 border-b border-red-200 text-red-600 text-xs font-bold px-4 py-2.5 flex items-center gap-2">
          <span>⚠️ {apiError || error}</span>
          <button onClick={() => { setApiError(""); void refresh(); }} className="ml-auto underline">
            重试
          </button>
        </div>
      )}
      {/* 顶部栏 */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-[1360px] mx-auto px-3 sm:px-5 min-h-14 sm:min-h-16 py-2.5 flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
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

          <div className="h-6 w-px bg-slate-200 mx-1 hidden md:block" />
          <span className="text-xs text-slate-400 hidden md:block">
            上传分类视频 · 管理合集与分集
          </span>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              onClick={() => setColForm({ open: true })}
              className="h-9 px-2.5 sm:px-4 rounded-xl bg-orange-500 text-white text-[11px] sm:text-xs font-bold hover:bg-orange-600 transition"
              title="先创建合集"
            >
              ＋ 新建合集
            </button>
            <button
              onClick={() => openAddEpisode()}
              className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-blue-500 text-white text-[11px] sm:text-xs font-bold hover:bg-blue-600 transition"
              title="为合集添加分集视频"
            >
              ＋ 添加分集
            </button>
            <Link
              href="/"
              className="h-9 px-2.5 sm:px-3 rounded-xl border border-slate-200 text-[11px] sm:text-xs font-bold text-slate-500 hover:bg-slate-50 transition inline-flex items-center"
            >
              ← 儿童端
            </Link>
            <button
              onClick={onResetDemo}
              className="h-9 px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              title="恢复为初始演示数据"
            >
              ↺ 恢复演示数据
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1360px] mx-auto px-3 sm:px-5 py-4 sm:py-6">
        {/* 数据概览（可点击作为快捷筛选） */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="合集总数"
            value={collections.length}
            color="#ff9f43"
            sub="按分类组织"
            active={tab === "collections" && bindFilter === "all"}
            onClick={() => {
              switchTab("collections");
              setBindFilter("all");
            }}
          />
          <StatCard
            label="分集总数"
            value={episodes.length}
            color="#54a0ff"
            sub="全部视频条目"
            active={tab === "episodes" && bindFilter === "all"}
            onClick={() => {
              switchTab("episodes");
              setBindFilter("all");
            }}
          />
          <StatCard
            label="已绑定视频"
            value={bound}
            color="#1dd1a1"
            sub="儿童端可播放"
            active={tab === "episodes" && bindFilter === "bound"}
            onClick={() => jumpTo("bound")}
          />
          <StatCard
            label="待绑定视频"
            value={pending}
            color="#ff6b6b"
            sub="点击去上传 →"
            active={tab === "episodes" && bindFilter === "pending"}
            onClick={() => jumpTo("pending")}
          />
        </div>

        {/* 主体：左侧分类导航 + 右侧内容 */}
        <div className="mt-6 flex flex-col lg:flex-row gap-5 items-start">
          {/* 分类筛选 */}
          <aside className="w-full lg:w-52 lg:sticky lg:top-20 shrink-0">
            <div className="bg-white rounded-2xl border border-slate-200/70 p-2.5 lg:p-3">
              <div className="hidden lg:flex items-center justify-between px-2 pb-2 mb-1 border-b border-slate-100">
                <span className="text-xs font-extrabold text-slate-500">
                  分类筛选
                </span>
                <span className="text-[11px] text-slate-300">
                  {CATEGORIES.length} 类
                </span>
              </div>
              <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible [&::-webkit-scrollbar]:hidden">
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

          {/* 内容与列表 */}
          <section className="flex-1 min-w-0 w-full">
            <div className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden">
              {/* 工具栏 */}
              <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-wrap items-center gap-2.5">
                <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
                  <button
                    onClick={() => switchTab("collections")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      tab === "collections"
                        ? "bg-white text-orange-500"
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
                        ? "bg-white text-blue-500"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    分集列表
                    <span className="ml-1 opacity-60">
                      {visibleEpisodes.length}
                    </span>
                  </button>
                </div>

                {/* 搜索框 */}
                <div className="relative flex-1 min-w-[160px] sm:min-w-[200px]">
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
                    className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50/60 text-xs outline-none focus:bg-white focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition"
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

                {/* 绑定状态筛选 */}
                {tab === "episodes" && (
                  <select
                    value={bindFilter}
                    onChange={(e) => setBindFilter(e.target.value as BindFilter)}
                    className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 outline-none focus:border-blue-400"
                  >
                    <option value="all">全部状态</option>
                    <option value="bound">● 已绑定</option>
                    <option value="pending">○ 待绑定</option>
                  </select>
                )}

                {hasFilter && (
                  <button
                    onClick={clearFilters}
                    className="px-2.5 py-2 rounded-lg text-xs font-bold text-orange-500 hover:bg-orange-50"
                  >
                    清空筛选
                  </button>
                )}
              </div>

              {/* 结果提示条 */}
              <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-400 flex-wrap">
                <span>
                  共 <b className="text-slate-600">{filtered.length}</b> 条结果
                  {activeCat !== "all" && (
                    <> · 分类「{getCategory(activeCat)?.name}」</>
                  )}
                  {q.trim() && <> · 关键词「{q.trim()}」</>}
                </span>
                <span className="hidden sm:inline">
                  {tab === "collections"
                    ? "点击「加集」为合集上传分集视频"
                    : "点击「上传视频」绑定本地文件"}
                </span>
              </div>

              {/* 列表：大屏表格 / 窄屏卡片自适应 */}
              <div className="hidden lg:block overflow-x-auto">
                {tab === "collections" ? (
                  <table className="w-full text-sm min-w-[780px]">
                    <thead>
                      <tr className="text-left text-[11px] text-slate-400 bg-white border-b border-slate-100">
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
                      {visibleCollections.map((c) => {
                        const eps = episodesOf(c.id);
                        const n = boundCountOf(c.id);
                        return (
                          <tr
                            key={c.id}
                            className="border-b border-slate-50 hover:bg-orange-50/30 transition"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="w-[72px] shrink-0 rounded-lg overflow-hidden border border-slate-100">
                                  <Cover spec={c} emojiSize="text-2xl" />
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
                                "内置演示封面"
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
                    <thead>
                      <tr className="text-left text-[11px] text-slate-400 bg-white border-b border-slate-100">
                        <th className="px-4 py-3 font-bold">封面 / 分集</th>
                        <th className="px-4 py-3 font-bold">所属合集</th>
                        <th className="px-4 py-3 font-bold">时长</th>
                        <th className="px-4 py-3 font-bold">节奏</th>
                        <th className="px-4 py-3 font-bold">状态</th>
                        <th className="px-4 py-3 font-bold text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEpisodes.map((e) => {
                        const c = collections.find(
                          (x) => x.id === e.collectionId
                        );
                        if (!c) return null;
                        const canPlay = Boolean(e.file && e.playable);
                        return (
                          <tr
                            key={e.id}
                            className={`border-b border-slate-50 transition ${
                              canPlay
                                ? "hover:bg-blue-50/30"
                                : "bg-amber-50/20 hover:bg-amber-50/50"
                            }`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="w-[72px] shrink-0 rounded-lg overflow-hidden border border-slate-100">
                                  <Cover
                                    spec={coverOf(c, e)}
                                    emojiSize="text-2xl"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-800">
                                    第 {e.no} 集 ·{" "}
                                    <Highlight text={e.title} q={q} />
                                  </div>
                                  <div className="text-xs text-slate-400 truncate max-w-[200px] mt-0.5">
                                    {e.file ? (
                                      <Highlight text={e.file} q={q} />
                                    ) : (
                                      "未绑定本地文件"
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
                              {canPlay ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[11px] font-bold">
                                  ● 已绑定
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-600 text-[11px] font-bold">
                                  ○ 待绑定
                                </span>
                              )}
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
                                    📤 上传视频
                                  </button>
                                )}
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
                  ? visibleCollections.map((c) => {
                      const eps = episodesOf(c.id);
                      const n = boundCountOf(c.id);
                      return (
                        <div
                          key={c.id}
                          className="rounded-xl border border-slate-200/80 bg-white p-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-24 shrink-0 rounded-lg overflow-hidden border border-slate-100">
                              <Cover spec={c} emojiSize="text-3xl" />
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
                  : visibleEpisodes.map((e) => {
                      const c = collections.find((x) => x.id === e.collectionId);
                      if (!c) return null;
                      const canPlay = Boolean(e.file && e.playable);
                      return (
                        <div
                          key={e.id}
                          className={`rounded-xl border p-3 ${
                            canPlay
                              ? "border-slate-200/80 bg-white"
                              : "border-amber-200 bg-amber-50/40"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-24 shrink-0 rounded-lg overflow-hidden border border-slate-100">
                              <Cover spec={coverOf(c, e)} emojiSize="text-3xl" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="font-bold text-sm text-slate-800 line-clamp-2">
                                第 {e.no} 集 · <Highlight text={e.title} q={q} />
                              </div>
                              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                {e.file ? (
                                  <Highlight text={e.file} q={q} />
                                ) : (
                                  "未绑定本地文件"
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
                                📤 上传视频
                              </button>
                            )}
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

              {/* 空状态 */}
              {filtered.length === 0 && (
                <div className="text-center py-14 px-4">
                  <div className="text-4xl mb-3">{hasFilter ? "🔍" : "📭"}</div>
                  <p className="text-sm font-bold text-slate-500">
                    {hasFilter
                      ? "没有找到匹配的内容"
                      : tab === "collections"
                      ? "还没有合集"
                      : "还没有分集"}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {hasFilter
                      ? "试试换个关键词，或清空筛选条件"
                      : "点击下方按钮开始添加内容"}
                  </p>
                  <div className="mt-4">
                    {hasFilter ? (
                      <button
                        onClick={clearFilters}
                        className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600"
                      >
                        清空筛选
                      </button>
                    ) : tab === "collections" ? (
                      <button
                        onClick={() => setColForm({ open: true })}
                        className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600"
                      >
                        ＋ 新建合集
                      </button>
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
          </section>
        </div>
      </div>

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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const danger = state.danger !== false;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-sm animate-pop overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 pb-4 text-center">
          <div
            className={`w-14 h-14 mx-auto mb-4 rounded-2xl flex items-center justify-center text-2xl ${
              danger ? "bg-red-50 text-red-500" : "bg-orange-50 text-orange-500"
            }`}
          >
            {danger ? "🗑️" : "📁"}
          </div>
          <h3
            id="confirm-title"
            className="text-lg font-extrabold text-slate-800"
          >
            {state.title}
          </h3>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            {state.desc}
          </p>
          {state.detail && (
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              {state.detail}
            </p>
          )}
        </div>
        <div className="px-6 py-4 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2.5">
          <button
            onClick={onClose}
            className="flex-1 h-10 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-bold hover:bg-slate-50 transition"
          >
            取消
          </button>
          <button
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
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  color,
  sub,
  active,
  onClick,
}: {
  label: string;
  value: number;
  color: string;
  sub: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`text-left bg-white rounded-2xl border p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3 transition ${
        active ? "border-orange-400 ring-2 ring-orange-100" : "border-slate-200/70"
      }`}
    >
      <div
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: `${color}1a` }}
      >
        <span className="w-3 h-3 rounded-full" style={{ background: color }} />
      </div>
      <div className="min-w-0">
        <div className="text-lg sm:text-xl font-extrabold leading-none text-slate-800">
          {value}
        </div>
        <div className="text-xs font-bold text-slate-500 mt-1">{label}</div>
        <div className="text-[11px] text-slate-300 truncate">{sub}</div>
      </div>
    </button>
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
      className={`shrink-0 lg:shrink w-auto lg:w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left transition ${
        active
          ? "bg-orange-50 text-orange-600 font-extrabold"
          : "text-slate-500 hover:bg-slate-50 font-medium"
      }`}
    >
      <span className="text-base leading-none">{emoji}</span>
      <span className="text-xs whitespace-nowrap" style={!active && color ? { color } : undefined}>
        {name}
      </span>
      <span
        className={`ml-auto text-[11px] rounded-full px-1.5 py-0.5 ${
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
    <AdminGate>
      <AdminConsole />
    </AdminGate>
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
