"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBaby } from "@/lib/baby-context";
import { CATEGORIES, type Zone } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { visibleCollection, type GateContext } from "@/lib/core";
import { Cover } from "@/components/Cover";

const ZONE_COLOR: Record<Zone, string> = {
  启蒙: "#1dd1a1",
  探索: "#ff9f43",
  进阶: "#54a0ff",
};

export default function HomePage() {
  const router = useRouter();
  const {
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    sessionUsedSec,
    paceOnly,
    dailyLocked,
    remainDailySec,
    newDayNotice,
    dismissNewDay,
  } = useBaby();
  const [activeCat, setActiveCat] = useState(CATEGORIES[0].id);
  const { collections: allCollections, episodesOf, boundCountOf } = useContent();

  const gateCtx: GateContext = {
    age,
    zone,
    dailyUsedSec,
    sessionUsedSec,
    dailyLimitSec,
    onceLimitSec,
    dailyLocked,
    paceOnly,
  };

  // 合集过滤 + 空分类自动隐藏
  const visibleCollections = allCollections.filter((c) =>
    visibleCollection(c, gateCtx)
  );
  const visibleCats = CATEGORIES.filter((c) =>
    visibleCollections.some((col) => col.cat.includes(c.id))
  );
  const currentCat = visibleCats.some((c) => c.id === activeCat)
    ? activeCat
    : visibleCats[0]?.id;
  const collections = visibleCollections.filter((c) => c.cat.includes(currentCat));
  const active = CATEGORIES.find((c) => c.id === currentCat);

  const remainMin = Math.ceil(remainDailySec / 60);
  const pct = Math.min(100, Math.round((dailyUsedSec / dailyLimitSec) * 100));

  return (
    <main className="min-h-screen bg-[#fdf7ef] px-3 sm:px-6 lg:px-8 py-3 sm:py-5 lg:py-6 max-w-[1440px] mx-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* 顶部状态栏：手机端两行紧凑，大屏单行 */}
      <header className="kid-card bg-white px-3.5 sm:px-7 py-3 sm:py-5 flex flex-wrap sm:flex-nowrap items-center gap-x-3 sm:gap-x-6 gap-y-3">
        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <div className="w-11 h-11 sm:w-16 sm:h-16 rounded-2xl bg-orange-50 flex items-center justify-center text-2xl sm:text-4xl shrink-0">
            👶
          </div>
          <div className="min-w-0">
            <div className="text-lg sm:text-3xl font-extrabold leading-tight text-gray-800 whitespace-nowrap">
              宝宝 · {age.years}岁{age.months}个月
            </div>
            <span
              className="inline-block mt-1 text-[11px] sm:text-sm font-bold px-2.5 sm:px-3 py-0.5 rounded-full text-white"
              style={{ background: ZONE_COLOR[zone] }}
            >
              {zone}档
            </span>
          </div>
        </div>

        <div className="order-3 w-full sm:order-none sm:flex-1 sm:min-w-[220px] lg:max-w-2xl">
          <div className="flex items-center justify-between text-xs sm:text-base font-bold mb-1.5 sm:mb-2">
            <span className="text-gray-500">
              今天已看 {Math.floor(dailyUsedSec / 60)} 分钟
            </span>
            <span className={dailyLocked ? "text-gray-400" : "text-orange-500"}>
              {dailyLocked ? "今天看完啦" : `还能看 ${remainMin} 分钟`}
            </span>
          </div>
          <div className="progress-track h-3.5 sm:h-5">
            <div
              className="progress-fill bg-gradient-to-r from-amber-400 to-orange-400"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <Link
          href="/settings"
          className="ml-auto w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-orange-50 flex items-center justify-center text-xl sm:text-2xl hover:bg-orange-100 transition shrink-0"
          title="设置"
          aria-label="设置"
        >
          ⚙️
        </Link>
      </header>

      {newDayNotice && (
        <div className="mt-3 sm:mt-4 kid-card bg-emerald-50 text-emerald-700 px-4 py-3 flex items-center gap-3 text-sm font-bold">
          <span className="text-2xl">🌅</span>
          <span className="flex-1">新的一天开始啦，今天又可以看动画咯！</span>
          <button
            onClick={dismissNewDay}
            className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 hover:bg-emerald-200 shrink-0"
            aria-label="关闭提示"
          >
            ✕
          </button>
        </div>
      )}

      {/* 主体：手机端横向分类 chips + 2列宫格；大屏左分类栏 + 宫格 */}
      <div className="mt-4 sm:mt-6 lg:flex lg:gap-6 items-start">
        <nav className="lg:w-48 lg:shrink-0 lg:sticky lg:top-6">
          <div className="grid grid-cols-4 sm:grid-cols-7 lg:flex lg:flex-col gap-2 sm:gap-1.5 lg:gap-1 lg:bg-white lg:rounded-3xl lg:p-2">
            {visibleCats.map((c) => {
              const on = c.id === currentCat;
              const count = visibleCollections.filter((col) =>
                col.cat.includes(c.id)
              ).length;
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveCat(c.id)}
                  className={`kid-card min-w-0 flex flex-col lg:flex-row items-center justify-center gap-1 lg:gap-3 px-2 py-2.5 lg:px-3 lg:py-2.5 transition ${
                    on
                      ? "bg-white ring-2"
                      : "bg-white/60 opacity-75 hover:opacity-100"
                  }`}
                  style={
                    on
                      ? ({ "--tw-ring-color": c.color } as React.CSSProperties)
                      : undefined
                  }
                >
                  <span className="text-2xl leading-none">{c.emoji}</span>
                  <span
                    className="text-xs lg:text-base font-bold whitespace-nowrap"
                    style={{ color: c.color }}
                  >
                    {c.name}
                  </span>
                  <span className="hidden lg:inline-block ml-auto text-xs font-bold text-gray-300">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <section className="flex-1 min-w-0 mt-1 sm:mt-2 lg:mt-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3 sm:mb-4">
            <h2 className="text-lg sm:text-2xl font-extrabold text-gray-700">
              {active && (
                <>
                  {active.emoji} {active.name}合集
                </>
              )}
            </h2>
            <span className="text-xs sm:text-sm font-bold text-gray-400">
              共 {collections.length} 个合集
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-5">
            {collections.map((c) => {
              const eps = episodesOf(c.id);
              const bound = boundCountOf(c.id);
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
                  className={`kid-card bg-white overflow-hidden flex flex-col ${
                    dailyLocked ? "opacity-50 grayscale" : ""
                  }`}
                >
                  <Cover
                    spec={c}
                    emojiSize="text-5xl sm:text-7xl"
                    badge={eps.length > 0 ? `${eps.length} 集` : "还没有内容"}
                    footer={
                      eps.length > 0 ? `已绑定 ${bound}/${eps.length}` : undefined
                    }
                  />
                  <div className="p-2.5 sm:p-4 flex-1 flex flex-col">
                    <div className="font-extrabold text-base sm:text-xl leading-snug line-clamp-1">
                      {c.title}
                    </div>
                    <div className="text-[11px] sm:text-sm text-gray-400 line-clamp-2 mt-1 flex-1">
                      {c.desc}
                    </div>
                    <div className="mt-2 sm:mt-3 flex flex-wrap gap-1">
                      {c.zones.map((z) => (
                        <span
                          key={z}
                          className="px-1.5 sm:px-2 py-0.5 rounded-lg text-[11px] font-bold"
                          style={{
                            color: ZONE_COLOR[z],
                            background: `${ZONE_COLOR[z]}1a`,
                          }}
                        >
                          {z}
                        </span>
                      ))}
                      {c.pace !== "正常" && (
                        <span className="px-1.5 sm:px-2 py-0.5 rounded-lg bg-blue-50 text-blue-500 text-[11px] font-bold">
                          {c.pace}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {collections.length === 0 && (
            <div className="text-center text-gray-400 py-16 sm:py-20">
              <div className="text-5xl sm:text-6xl mb-3">☁️</div>
              <p className="text-base sm:text-lg font-bold">这个分类还没有合集哦</p>
            </div>
          )}
        </section>
      </div>

      <footer className="text-center text-xs text-gray-400 mt-8 sm:mt-10 pb-2">
        纯本地 · 无网络 · 无广告
      </footer>
    </main>
  );
}
