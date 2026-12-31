"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBaby } from "@/lib/baby-context";
import { CATEGORIES, fmtDuration, type Zone } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { RECENT_PROGRESS_LIMIT, visibleCollection, type GateContext } from "@/lib/core";
import { getActiveCat, setActiveCat } from "@/lib/watch-progress";
import { Cover } from "@/components/Cover";

// 分区标签配色（辅助色，浅底深字保证对比度）
const ZONE_COLOR: Record<Zone, string> = {
  启蒙: "#247A55",
  探索: "#2F7BA8",
  进阶: "#5B4BC4",
  成长: "#B45309",
};

export default function HomePage() {
  const router = useRouter();
  const {
    birthdaySet,
    synced,
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    sessionUsedSec,
    paceOnly,
    blockExternalLinks,
    dailyLocked,
    remainDailySec,
    newDayNotice,
    dismissNewDay,
  } = useBaby();
  const [activeCat, setActiveCatState] = useState(CATEGORIES[0].id);
  const [query, setQuery] = useState("");
  const {
    collections: allCollections,
    episodesOf,
    boundCountOf,
    totalDurationOf,
    favorites,
    recent,
    loading,
    error,
    refresh,
  } = useContent();

  // 从合集页/播放页返回时恢复上次选中的分类（水合后再读本机偏好，避免 SSR 不一致）
  useEffect(() => {
    setActiveCatState(getActiveCat());
  }, []);

  const selectCat = (catId: string) => {
    setActiveCatState(catId);
    setActiveCat(catId);
  };

  // 首次启动只引导填生日；完成后直接进入首页
  useEffect(() => {
    if (synced && !birthdaySet) router.replace("/birthday?from=onboarding");
  }, [synced, birthdaySet, router]);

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

  const visibleCollections = allCollections.filter((c) =>
    visibleCollection(c, gateCtx)
  );
  const visibleCats = CATEGORIES.filter((c) =>
    visibleCollections.some((col) => col.cat.includes(c.id))
  );
  const currentCat = visibleCats.some((c) => c.id === activeCat)
    ? activeCat
    : visibleCats[0]?.id;
  const trimmedQuery = query.trim();
  const collections = trimmedQuery
    ? visibleCollections.filter((c) => c.title.includes(trimmedQuery))
    : visibleCollections.filter((c) => c.cat.includes(currentCat));
  const visibleIds = new Set(visibleCollections.map((c) => c.id));
  const recentVisible = recent
    .filter((r) => r.episode && r.collection && visibleIds.has(r.collection.id))
    .slice(0, RECENT_PROGRESS_LIMIT);
  const favVisible = favorites
    .map((id) => visibleCollections.find((c) => c.id === id))
    .filter((c): c is (typeof visibleCollections)[number] => Boolean(c));

  const remainMin = Math.ceil(remainDailySec / 60);
  const pct = dailyLimitSec > 0 ? Math.min(100, Math.round((dailyUsedSec / dailyLimitSec) * 100)) : 0;

  return (
    <main className="kid-shell kid-deco bg-[#FFFCF6] text-[#51483F]">
      <div className="mx-auto w-full max-w-[1280px] h-full flex flex-col px-4 sm:px-6 pt-3 sm:pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {/* 固定状态卡：家长中心入口以 48×48 图标置于卡片右上角 */}
        <section className="shrink-0 kid-card px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3 lg:flex-1 min-w-0">
              <div className="w-12 h-12 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[26px] shrink-0">
                👶
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[20px] font-semibold leading-tight text-[#51483F] truncate">
                  宝宝 · {age.years}岁{age.months}个月
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span
                    className="k-tag"
                    style={{ background: `${ZONE_COLOR[zone]}1F`, color: ZONE_COLOR[zone] }}
                  >
                    {zone}档
                  </span>
                  <span className="text-[14px] font-semibold text-[#6B5E52]">
                    今天已看 {Math.floor(dailyUsedSec / 60)} 分钟
                  </span>
                </div>
              </div>
              <Link
                href="/settings"
                className="k-icon-48 bg-[#FFF4E5] hover:bg-[#FFE4C4] text-[18px]"
                aria-label="进入家长中心"
              >
                🔒
              </Link>
            </div>
            <div className="lg:flex-[1.2] min-w-0">
              <div className="flex items-center justify-between text-[14px] sm:text-[15px] font-semibold text-[#6B5E52]">
                <span>今日观看进度</span>
                <span className={dailyLocked ? "text-[#6B5E52]" : "text-[#A85710]"}>
                  {dailyLocked ? "今天看完啦" : `还能看 ${remainMin} 分钟`}
                </span>
              </div>
              <div className="k-progress mt-2">
                <i style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>
        </section>

        {newDayNotice && (
          <div className="shrink-0 kid-card mt-2 px-4 py-2.5 flex items-center gap-3 bg-[#EEF6E3]">
            <span className="w-12 h-12 rounded-full bg-white flex items-center justify-center text-[20px] shrink-0">
              🌅
            </span>
            <span className="flex-1 text-[15px] font-semibold text-[#4F7A2E]">
              新的一天开始啦，今天又可以看动画咯！
            </span>
            <button
              onClick={dismissNewDay}
              className="k-icon-48 text-[#4F7A2E] hover:bg-white/70 text-lg"
              aria-label="关闭提示"
            >
              ✕
            </button>
          </div>
        )}

        {dailyLocked && (
          <div className="shrink-0 kid-card mt-2 px-4 py-2.5 flex items-center gap-2 bg-[#EEF6E3]">
            <span className="text-[18px]">🌙</span>
            <span className="text-[14px] font-semibold text-[#4F7A2E]">
              今天的动画时间用完啦，明天再来吧
            </span>
          </div>
        )}

        {/* 搜索动画片：跨分类按标题筛选 */}
        <div className="shrink-0 mt-3">
          <div className="kid-card px-3 py-2 flex items-center gap-2">
            <span className="text-[20px] leading-none" aria-hidden="true">🔍</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索动画片"
              aria-label="搜索动画片"
              className="flex-1 min-w-0 bg-transparent outline-none text-[16px] font-semibold text-[#51483F] placeholder:text-[#968B80]"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="w-9 h-9 rounded-full bg-[#FFF1E0] text-[#A85710] font-bold"
                aria-label="清除搜索"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* 固定分类栏 */}
        {!trimmedQuery && visibleCats.length > 0 && (
          <nav className="shrink-0 mt-3 -mx-1 px-1 overflow-x-auto no-scrollbar">
            <div className="flex gap-2 min-w-max py-0.5">
              {visibleCats.map((c) => {
                const on = c.id === currentCat;
                const count = visibleCollections.filter((col) =>
                  col.cat.includes(c.id)
                ).length;
                return (
                  <button
                    key={c.id}
                    onClick={() => selectCat(c.id)}
                    className={`k-press h-12 px-4 rounded-[16px] flex items-center gap-2 border-2 text-[16px] font-semibold whitespace-nowrap transition-colors ${
                      on
                        ? "bg-[#FFF1E0] border-[#FFB879] text-[#A85710]"
                        : "bg-white border-transparent text-[#6B5E52] shadow-[0_2px_10px_rgba(90,75,55,0.06)]"
                    }`}
                    aria-pressed={on}
                  >
                    <span className="text-[20px] leading-none">{c.emoji}</span>
                    <span>{c.name}</span>
                    <span
                      className={`text-[13px] font-semibold ${
                        on ? "text-[#A85710]/70" : "text-[#7E7163]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {/* 仅卡片列表内部滚动，卡片固定尺寸；分类栏已包含分类与数量，不再重复分区标题 */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar mt-4 pb-2">
          {!trimmedQuery && recentVisible.length > 0 && (
            <section className="mb-4">
              <h2 className="text-[17px] font-bold text-[#51483F] px-1 mb-2">🕒 最近播放</h2>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {recentVisible.map((r) => {
                  const pctDone = r.durationSec > 0
                    ? Math.min(100, Math.round((r.posSec / r.durationSec) * 100))
                    : 0;
                  return (
                    <Link
                      key={r.episodeId}
                      href={`/player/${r.episodeId}`}
                      className="kid-card shrink-0 w-[152px] overflow-hidden k-press"
                    >
                      <div className="h-[84px] relative">
                        <Cover
                          spec={r.collection!}
                          orientation={r.collection!.orientation}
                          aspect="auto"
                          className="!h-full"
                          emojiSize="text-3xl"
                          badge={`第 ${r.episode!.no} 集`}
                        />
                      </div>
                      <div className="px-2.5 py-2">
                        <div className="text-[14px] font-semibold text-[#51483F] truncate">
                          {r.collection!.title}
                        </div>
                        <div className="k-progress mt-1.5 !h-1.5">
                          <i style={{ width: `${pctDone}%` }} />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
          {!trimmedQuery && favVisible.length > 0 && (
            <section className="mb-4">
              <h2 className="text-[17px] font-bold text-[#51483F] px-1 mb-2">⭐ 我的收藏</h2>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {favVisible.map((c) => (
                  <Link
                    key={c.id}
                    href={`/collection/${c.id}`}
                    className="kid-card shrink-0 w-[152px] overflow-hidden k-press"
                  >
                    <div className="h-[84px]">
                      <Cover
                        spec={c}
                        orientation={c.orientation}
                        aspect="auto"
                        className="!h-full"
                        emojiSize="text-3xl"
                      />
                    </div>
                    <div className="px-2.5 py-2 text-[14px] font-semibold text-[#51483F] truncate">
                      {c.title}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {loading && allCollections.length === 0 ? (
            <div className="kid-card-grid" aria-hidden="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="kid-card kid-tile overflow-hidden">
                  <div className="kid-tile-cover k-skeleton" />
                  <div className="kid-tile-body">
                    <div className="k-skeleton h-4 w-3/4 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : error && allCollections.length === 0 ? (
            <section className="kid-card kid-card-lg mx-auto max-w-2xl px-6 py-9 text-center animate-pop">
              <div className="mx-auto w-20 h-20 rounded-full bg-[#FBEFEA] flex items-center justify-center text-[42px]">
                📶
              </div>
              <h3 className="mt-4 text-[22px] font-bold text-[#51483F]">内容加载失败</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[#6B5E52]">
                网络好像不太顺畅，请检查网络后重试
              </p>
              <button onClick={() => void refresh()} className="k-btn k-btn-primary mt-6">
                ↻ 重新加载
              </button>
            </section>
          ) : allCollections.length === 0 ? (
            <section className="kid-card kid-card-lg mx-auto max-w-2xl px-6 py-9 text-center animate-pop">
              <div className="mx-auto w-20 h-20 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[42px]">
                📭
              </div>
              <h3 className="mt-4 text-[22px] font-bold text-[#51483F]">还没有可看的动画</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[#6B5E52]">
                请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <span className="k-tag" style={{ background: "#FFF4D6", color: "#9A5B00" }}>① 新建合集</span>
                <span className="text-[#7E7163] font-semibold">→</span>
                <span className="k-tag" style={{ background: "#FFF1E0", color: "#A85710" }}>② 添加分集</span>
                <span className="text-[#7E7163] font-semibold">→</span>
                <span className="k-tag" style={{ background: "#EEF6E3", color: "#4F7A2E" }}>③ 上传视频</span>
              </div>
              <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                <button onClick={() => void refresh()} className="k-btn k-btn-primary">↻ 刷新内容</button>
                <Link href="/settings" className="k-btn k-btn-outline">🔒 前往家长中心</Link>
              </div>
            </section>
          ) : collections.length > 0 ? (
            <div className="kid-card-grid">
              {collections.map((c) => {
                const eps = episodesOf(c.id);
                const totalSec = totalDurationOf(c.id);
                return (
                  <Link
                    key={c.id}
                    href={`/collection/${c.id}`}
                    onClick={(e) => {
                      if (dailyLocked) {
                        e.preventDefault();
                        router.push("/end?type=daily");
                      }
                    }}
                    className="kid-card kid-tile k-press"
                  >
                    <div className="kid-tile-cover">
                      <Cover
                        spec={c}
                        orientation={c.orientation}
                        aspect="auto"
                        className="!h-full"
                        emojiSize="text-5xl sm:text-6xl"
                        badge={eps.length > 0 ? `${eps.length} 集` : "待添加"}
                        duration={
                          eps.length > 0 && totalSec > 0 ? fmtDuration(totalSec) : undefined
                        }
                      />
                      {dailyLocked && (
                        <span
                          role="img"
                          aria-label="今日观看时间已用完"
                          className="absolute inset-0 flex items-center justify-center pointer-events-none"
                        >
                          <svg
                            viewBox="0 0 56 56"
                            className="w-14 h-14 drop-shadow-[0_3px_10px_rgba(90,75,55,0.22)]"
                            aria-hidden="true"
                          >
                            <circle cx="28" cy="28" r="27" fill="#FFFFFF" />
                            <circle
                              cx="28"
                              cy="28"
                              r="20"
                              fill="none"
                              stroke="#D93934"
                              strokeWidth="4"
                            />
                            <line
                              x1="13.9"
                              y1="42.1"
                              x2="42.1"
                              y2="13.9"
                              stroke="#D93934"
                              strokeWidth="4"
                              strokeLinecap="round"
                            />
                          </svg>
                        </span>
                      )}
                    </div>
                    <div className="kid-tile-body">
                      <h3 className="text-[16px] font-semibold leading-[22px] text-[#51483F] truncate text-left w-full">
                        {c.title}
                      </h3>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="kid-card px-6 py-10 text-center">
              <div className="mx-auto w-16 h-16 rounded-full bg-[#FFF1E0] flex items-center justify-center text-[32px]">
                ☁️
              </div>
              <p className="mt-3 text-[18px] font-semibold text-[#51483F]">
                当前分类还没有可看的合集
              </p>
              <p className="mt-1 text-[14px] text-[#6B5E52]">
                换个分类看看，或在管理后台添加适合宝宝的动画
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
