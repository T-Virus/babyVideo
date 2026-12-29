"use client";

import { useEffect, useState } from "react";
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
    birthdaySet,
    synced,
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
  const collections = visibleCollections.filter((c) => c.cat.includes(currentCat));
  const active = CATEGORIES.find((c) => c.id === currentCat);

  const remainMin = Math.ceil(remainDailySec / 60);
  const pct = Math.min(100, Math.round((dailyUsedSec / dailyLimitSec) * 100));

  return (
    <main className="kid-shell bg-[#FFF9F0] text-[#263238]">
      <div className="mx-auto w-full max-w-[1280px] h-full flex flex-col px-4 sm:px-6 pt-3 sm:pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {/* 固定顶栏：标题 + 家长中心入口 */}
        <header className="shrink-0 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[#9AA3AF]">宝宝专属动画</p>
            <h1 className="text-[26px] sm:text-[30px] font-bold leading-tight text-[#263238]">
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

        {/* 固定状态卡 */}
        <section className="shrink-0 kid-card mt-3 px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3 lg:flex-1 min-w-0">
              <div className="w-14 h-14 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[30px] shrink-0">
                👶
              </div>
              <div className="min-w-0">
                <div className="text-[20px] font-semibold leading-tight text-[#263238] truncate">
                  宝宝 · {age.years}岁{age.months}个月
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span
                    className="k-tag"
                    style={{ background: `${ZONE_COLOR[zone]}1F`, color: ZONE_COLOR[zone] }}
                  >
                    {zone}档
                  </span>
                  <span className="text-[14px] font-semibold text-[#5B6470]">
                    今天已看 {Math.floor(dailyUsedSec / 60)} 分钟
                  </span>
                </div>
              </div>
            </div>
            <div className="lg:flex-[1.2] min-w-0">
              <div className="flex items-center justify-between text-[14px] sm:text-[15px] font-semibold text-[#5B6470]">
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
          <div className="shrink-0 kid-card mt-2 px-4 py-2.5 flex items-center gap-3 bg-[#EAF8F0]">
            <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[20px] shrink-0">
              🌅
            </span>
            <span className="flex-1 text-[15px] font-semibold text-[#2E7D55]">
              新的一天开始啦，今天又可以看动画咯！
            </span>
            <button
              onClick={dismissNewDay}
              className="w-11 h-11 rounded-full text-[#2E7D55] hover:bg-white/70 flex items-center justify-center text-lg shrink-0"
              aria-label="关闭提示"
            >
              ✕
            </button>
          </div>
        )}

        {dailyLocked && (
          <div className="shrink-0 kid-card mt-2 px-4 py-2.5 flex items-center gap-2 bg-[#EAF8F0]">
            <span className="text-[18px]">🌙</span>
            <span className="text-[14px] font-semibold text-[#2E7D55]">
              今天的动画时间用完啦，明天再来吧
            </span>
          </div>
        )}

        {/* 固定分类栏 */}
        {visibleCats.length > 0 && (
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
                    onClick={() => setActiveCat(c.id)}
                    className={`k-press h-12 px-4 rounded-[16px] flex items-center gap-2 border-2 text-[16px] font-semibold whitespace-nowrap transition-colors ${
                      on
                        ? "bg-[#E8F3FF] border-[#4DA8FF] text-[#2F80ED]"
                        : "bg-white border-transparent text-[#5B6470] shadow-[0_2px_10px_rgba(38,50,56,0.06)]"
                    }`}
                    aria-pressed={on}
                  >
                    <span className="text-[20px] leading-none">{c.emoji}</span>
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

        {/* 固定分区标题 */}
        <div className="shrink-0 mt-3 flex items-baseline justify-between gap-2">
          <h2 className="text-[20px] sm:text-[22px] font-bold leading-tight text-[#263238]">
            {active ? `${active.emoji} ${active.name}合集` : "全部合集"}
          </h2>
          <span className="text-[14px] font-semibold text-[#5B6470]">
            共 {collections.length} 个合集
          </span>
        </div>

        {/* 仅卡片列表内部滚动，卡片固定尺寸 */}
        <div className="flex-1 min-h-0 overflow-y-auto mt-3 pr-0.5 pb-2">
          {allCollections.length === 0 ? (
            <section className="kid-card kid-card-lg mx-auto max-w-2xl px-6 py-9 text-center animate-pop">
              <div className="mx-auto w-20 h-20 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[42px]">
                📭
              </div>
              <h3 className="mt-4 text-[22px] font-bold text-[#263238]">还没有可看的动画</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[#5B6470]">
                请前往管理后台新建合集、添加分集并上传视频，添加完成后这里会自动显示。
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <span className="k-tag" style={{ background: "#FFF4D6", color: "#8A5A00" }}>① 新建合集</span>
                <span className="text-[#9AA3AF] font-semibold">→</span>
                <span className="k-tag" style={{ background: "#E8F3FF", color: "#2F80ED" }}>② 添加分集</span>
                <span className="text-[#9AA3AF] font-semibold">→</span>
                <span className="k-tag" style={{ background: "#E6F8EE", color: "#2E7D55" }}>③ 上传视频</span>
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
                    className={`kid-card kid-tile k-press ${dailyLocked ? "opacity-55 grayscale" : ""}`}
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
                    </div>
                    <div className="kid-tile-body">
                      <h3 className="text-[17px] sm:text-[19px] font-semibold leading-snug text-[#263238] truncate">
                        {c.title}
                      </h3>
                      <p className="mt-1 text-[13px] sm:text-[14px] leading-snug text-[#5B6470] truncate">
                        {c.desc || "适合宝宝的动画合集"}
                      </p>
                      <div className="mt-auto flex items-center gap-1.5 overflow-hidden">
                        {catName && (
                          <span className="k-tag !text-[12px] !px-2" style={{ background: "#E8F3FF", color: "#2F80ED" }}>
                            {catName}
                          </span>
                        )}
                        {c.zones.map((z) => (
                          <span
                            key={z}
                            className="k-tag !text-[12px] !px-2"
                            style={{ background: `${ZONE_COLOR[z]}1A`, color: ZONE_COLOR[z] }}
                          >
                            {z}
                          </span>
                        ))}
                        {c.pace !== "正常" && (
                          <span className="k-tag !text-[12px] !px-2" style={{ background: "#FFF4D6", color: "#8A5A00" }}>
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
            <div className="kid-card px-6 py-10 text-center">
              <div className="mx-auto w-16 h-16 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[32px]">
                ☁️
              </div>
              <p className="mt-3 text-[18px] font-semibold text-[#263238]">
                当前分类还没有可看的合集
              </p>
              <p className="mt-1 text-[14px] text-[#5B6470]">
                换个分类看看，或在管理后台添加适合宝宝的动画
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
