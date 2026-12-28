"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBaby } from "@/lib/baby-context";
import { CATEGORIES, fmtDuration, getCategory, type Zone } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { visibleCollection, type GateContext } from "@/lib/core";
import { Cover } from "@/components/Cover";

// 分区标签配色（辅助色，浅底深字保证对比度）
const ZONE_COLOR: Record<Zone, string> = {
  启蒙: "#2E8B62",
  探索: "#2F80ED",
  进阶: "#6A5AE0",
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
  const {
    collections: allCollections,
    episodesOf,
    boundCountOf,
    totalDurationOf,
    refresh,
  } = useContent();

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
    <main className="min-h-[100dvh] bg-[#FFF9F0] text-[#263238]">
      <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {/* 顶部：页面标题 + 家长中心入口（角落小按钮，不与儿童内容混淆） */}
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[#9AA3AF]">宝宝专属动画</p>
            <h1 className="mt-0.5 text-[28px] sm:text-[34px] font-bold leading-[1.2] text-[#263238]">
              宝宝动画
            </h1>
          </div>
          <Link
            href="/settings"
            className="k-btn k-btn-outline k-btn-sm shrink-0 !px-4"
            aria-label="进入家长中心"
          >
            <span aria-hidden>🔒</span>
            <span>家长中心</span>
          </Link>
        </header>

        {/* 宝宝信息 + 今日进度 */}
        <section className="kid-card mt-4 p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3 lg:flex-1 min-w-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[30px] sm:text-[34px] shrink-0">
                👶
              </div>
              <div className="min-w-0">
                <div className="text-[20px] sm:text-[24px] font-semibold leading-tight text-[#263238] truncate">
                  宝宝 · {age.years}岁{age.months}个月
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span
                    className="k-tag"
                    style={{
                      background: `${ZONE_COLOR[zone]}1F`,
                      color: ZONE_COLOR[zone],
                    }}
                  >
                    {zone}档
                  </span>
                  <span className="text-[14px] sm:text-[15px] font-semibold text-[#5B6470]">
                    今天已看 {Math.floor(dailyUsedSec / 60)} 分钟
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:flex-[1.2] min-w-0">
              <div className="flex items-center justify-between text-[15px] sm:text-[16px] font-semibold text-[#5B6470]">
                <span>今日观看进度</span>
                <span className={dailyLocked ? "text-[#5B6470]" : "text-[#2F80ED]"}>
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
          <div className="kid-card mt-3 px-4 py-3 flex items-center gap-3 bg-[#EAF8F0]">
            <span className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[22px] shrink-0">
              🌅
            </span>
            <span className="flex-1 text-[15px] sm:text-[16px] font-semibold text-[#2E7D55]">
              新的一天开始啦，今天又可以看动画咯！
            </span>
            <button
              onClick={dismissNewDay}
              className="w-12 h-12 -mr-2 rounded-full text-[#2E7D55] hover:bg-white/70 flex items-center justify-center text-lg shrink-0"
              aria-label="关闭提示"
            >
              ✕
            </button>
          </div>
        )}

        {/* 空库统一引导：与 Android / Harmony 保持一致 */}
        {allCollections.length === 0 ? (
          <section className="kid-card kid-card-lg mt-5 sm:mt-6 mx-auto max-w-2xl px-6 py-10 sm:px-10 sm:py-12 text-center animate-pop">
            <div className="mx-auto w-24 h-24 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[48px]">
              📭
            </div>
            <h2 className="mt-5 text-[24px] sm:text-[28px] font-bold leading-[1.3] text-[#263238]">
              还没有可看的动画
            </h2>
            <p className="mt-3 mx-auto max-w-md text-[16px] sm:text-[18px] leading-relaxed text-[#5B6470]">
              请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <span className="k-tag" style={{ background: "#FFF4D6", color: "#8A5A00" }}>
                ① 新建合集
              </span>
              <span className="text-[#9AA3AF] font-semibold">→</span>
              <span className="k-tag" style={{ background: "#E8F3FF", color: "#2F80ED" }}>
                ② 添加分集
              </span>
              <span className="text-[#9AA3AF] font-semibold">→</span>
              <span className="k-tag" style={{ background: "#E6F8EE", color: "#2E7D55" }}>
                ③ 上传视频
              </span>
            </div>
            <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <button
                onClick={() => void refresh()}
                className="k-btn k-btn-primary"
              >
                ↻ 刷新内容
              </button>
              <Link href="/settings" className="k-btn k-btn-outline">
                🔒 前往家长中心
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* 分类入口：横向大号 chips，三端一致 */}
            {visibleCats.length > 0 && (
              <nav className="mt-5 sm:mt-6 -mx-1 px-1 overflow-x-auto no-scrollbar">
                <div className="flex gap-2 min-w-max py-1">
                  {visibleCats.map((c) => {
                    const on = c.id === currentCat;
                    const count = visibleCollections.filter((col) =>
                      col.cat.includes(c.id)
                    ).length;
                    return (
                      <button
                        key={c.id}
                        onClick={() => setActiveCat(c.id)}
                        className={`k-press h-12 px-4 rounded-[16px] flex items-center gap-2 border-2 text-[16px] font-semibold whitespace-nowrap transition-colors ${
                          on
                            ? "bg-[#E8F3FF] border-[#4DA8FF] text-[#2F80ED]"
                            : "bg-white border-transparent text-[#5B6470] shadow-[0_2px_10px_rgba(38,50,56,0.06)]"
                        }`}
                        aria-pressed={on}
                      >
                        <span className="text-[22px] leading-none">{c.emoji}</span>
                        <span>{c.name}</span>
                        <span
                          className={`text-[13px] font-semibold ${
                            on ? "text-[#2F80ED]/70" : "text-[#9AA3AF]"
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

            <section className="mt-5 sm:mt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[22px] sm:text-[28px] font-bold leading-[1.3] text-[#263238]">
                  {active ? `${active.emoji} ${active.name}合集` : "全部合集"}
                </h2>
                <span className="text-[14px] sm:text-[15px] font-semibold text-[#5B6470]">
                  共 {collections.length} 个合集
                </span>
              </div>

              {collections.length > 0 ? (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
                  {collections.map((c) => {
                    const eps = episodesOf(c.id);
                    const totalSec = totalDurationOf(c.id);
                    const catName = getCategory(c.cat[0])?.name;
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
                        className={`kid-card k-press overflow-hidden flex flex-col ${
                          dailyLocked ? "opacity-55 grayscale" : ""
                        }`}
                      >
                        <Cover
                          spec={c}
                          orientation={c.orientation}
                          emojiSize="text-6xl sm:text-7xl"
                          badge={eps.length > 0 ? `${eps.length} 集` : "待添加"}
                          duration={
                            eps.length > 0 && totalSec > 0
                              ? fmtDuration(totalSec)
                              : undefined
                          }
                        />
                        <div className="p-4 flex-1 flex flex-col">
                          <h3 className="text-[20px] sm:text-[22px] font-semibold leading-[1.3] text-[#263238] line-clamp-2">
                            {c.title}
                          </h3>
                          <p className="mt-1.5 text-[15px] sm:text-[16px] leading-relaxed text-[#5B6470] line-clamp-2 flex-1">
                            {c.desc || "适合宝宝的动画合集"}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-1.5">
                            {catName && (
                              <span
                                className="k-tag"
                                style={{ background: "#E8F3FF", color: "#2F80ED" }}
                              >
                                {catName}
                              </span>
                            )}
                            {c.zones.map((z) => (
                              <span
                                key={z}
                                className="k-tag"
                                style={{
                                  background: `${ZONE_COLOR[z]}1A`,
                                  color: ZONE_COLOR[z],
                                }}
                              >
                                {z}
                              </span>
                            ))}
                            {c.pace !== "正常" && (
                              <span
                                className="k-tag"
                                style={{ background: "#FFF4D6", color: "#8A5A00" }}
                              >
                                {c.pace}
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="kid-card mt-4 px-6 py-10 sm:py-12 text-center">
                  <div className="mx-auto w-20 h-20 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[38px]">
                    ☁️
                  </div>
                  <p className="mt-4 text-[20px] sm:text-[22px] font-semibold text-[#263238]">
                    当前分类还没有可看的合集
                  </p>
                  <p className="mt-1.5 text-[15px] sm:text-[16px] text-[#5B6470]">
                    换个分类看看，或在管理后台添加适合宝宝的动画
                  </p>
                </div>
              )}
            </section>
          </>
        )}

        <footer className="mt-8 sm:mt-10 pb-2 text-center text-[14px] text-[#9AA3AF]">
          内容来自家庭服务端 · 无广告
        </footer>
      </div>
    </main>
  );
}
