"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { getCategory, coverOf, fmtDuration, type Zone } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { visibleCollection, type GateContext } from "@/lib/core";
import { Cover } from "@/components/Cover";

const ZONE_COLOR: Record<Zone, string> = {
  启蒙: "#2E8B62",
  探索: "#2F80ED",
  进阶: "#6A5AE0",
};

export default function CollectionPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { collections, episodesOf, totalDurationOf } = useContent();
  const collection = collections.find((c) => c.id === params.id);
  const {
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    sessionUsedSec,
    paceOnly,
    dailyLocked,
  } = useBaby();

  // 每日锁定后深链进入合集页，统一跳「今天看完啦」
  useEffect(() => {
    if (dailyLocked) router.replace("/end?type=daily");
  }, [dailyLocked, router]);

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

  if (dailyLocked) return null;

  if (!collection) {
    return (
      <main className="min-h-[100dvh] bg-[#FFF9F0] flex items-center justify-center p-5">
        <div className="kid-card kid-card-lg w-full max-w-sm px-6 py-10 text-center animate-pop">
          <div className="mx-auto w-20 h-20 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[38px]">
            😕
          </div>
          <p className="mt-4 text-[22px] font-bold text-[#263238]">找不到这个合集</p>
          <p className="mt-2 text-[16px] text-[#5B6470]">可能已被删除或链接有误</p>
          <Link href="/" className="k-btn k-btn-primary k-btn-block mt-6">
            返回首页
          </Link>
        </div>
      </main>
    );
  }

  if (!visibleCollection(collection, gateCtx)) {
    return (
      <main className="min-h-[100dvh] bg-[#FFF9F0] flex items-center justify-center p-5">
        <div className="kid-card kid-card-lg w-full max-w-sm px-6 py-10 text-center animate-pop">
          <div className="mx-auto w-20 h-20 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[38px]">
            🔒
          </div>
          <p className="mt-4 text-[22px] font-bold text-[#263238]">这个合集暂时不能看</p>
          <p className="mt-2 text-[16px] text-[#5B6470]">
            换个适合宝宝的动画吧
          </p>
          <Link href="/" className="k-btn k-btn-primary k-btn-block mt-6">
            返回首页
          </Link>
        </div>
      </main>
    );
  }

  const cat = getCategory(collection.cat[0]);
  const eps = episodesOf(collection.id);
  const totalSec = totalDurationOf(collection.id);

  return (
    <main className="min-h-[100dvh] bg-[#FFF9F0] text-[#263238]">
      <div className="mx-auto w-full max-w-[1120px] px-5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {/* 顶栏 */}
        <header className="flex items-center gap-3">
          <Link
            href="/"
            className="k-icon-btn"
            aria-label="返回首页"
          >
            ←
          </Link>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-[#9AA3AF]">合集详情</div>
            <div className="text-[16px] sm:text-[18px] font-semibold text-[#5B6470] truncate">
              {cat?.emoji} {cat?.name}
            </div>
          </div>
        </header>

        {/* 合集封面 + 简介 */}
        <section className="kid-card kid-card-lg mt-4 overflow-hidden">
          {collection.orientation === "portrait" ? (
            <div className="p-4 sm:p-6 flex justify-center bg-[#E8F3FF]">
              <Cover
                spec={collection}
                orientation={collection.orientation}
                className="max-w-[min(100%,320px)] rounded-[20px]"
                emojiSize="text-6xl sm:text-8xl"
                badge={`${eps.length} 集`}
                duration={totalSec > 0 ? fmtDuration(totalSec) : undefined}
              />
            </div>
          ) : (
            <Cover
              spec={collection}
              orientation={collection.orientation}
              className="aspect-video sm:aspect-[21/9]"
              emojiSize="text-6xl sm:text-8xl"
              badge={eps.length > 0 ? `${eps.length} 集` : "待添加"}
              duration={totalSec > 0 ? fmtDuration(totalSec) : undefined}
            />
          )}
          <div className="p-5 sm:p-8">
            <h1 className="text-[26px] sm:text-[34px] font-bold leading-[1.25] text-[#263238]">
              {collection.title}
            </h1>
            <p className="mt-2.5 text-[16px] sm:text-[18px] leading-relaxed text-[#5B6470]">
              {collection.desc || "适合宝宝的动画合集"}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2">
              {cat && (
                <span
                  className="k-tag"
                  style={{ background: "#E8F3FF", color: "#2F80ED" }}
                >
                  {cat.emoji} {cat.name}
                </span>
              )}
              {collection.zones.map((z) => (
                <span
                  key={z}
                  className="k-tag"
                  style={{
                    background: `${ZONE_COLOR[z]}1A`,
                    color: ZONE_COLOR[z],
                  }}
                >
                  {z}档
                </span>
              ))}
              {collection.pace !== "正常" && (
                <span
                  className="k-tag"
                  style={{ background: "#FFF4D6", color: "#8A5A00" }}
                >
                  {collection.pace}节奏
                </span>
              )}
              <span
                className="k-tag"
                style={{ background: "#F4F7FB", color: "#5B6470" }}
              >
                共 {eps.length} 集{totalSec > 0 ? ` · ${fmtDuration(totalSec)}` : ""}
              </span>
            </div>
          </div>
        </section>

        {/* 分集列表 */}
        <section className="mt-7 sm:mt-8">
          <div className="flex items-baseline justify-between gap-2 mb-3 sm:mb-4">
            <h2 className="text-[22px] sm:text-[28px] font-bold leading-[1.3] text-[#263238]">
              选一集开始看
            </h2>
            <span className="text-[14px] sm:text-[15px] font-semibold text-[#5B6470]">
              共 {eps.length} 集
            </span>
          </div>

          {eps.length > 0 ? (
            <div className="space-y-3">
              {eps.map((ep) => {
                const canPlay = Boolean(ep.file && ep.playable);
                return (
                  <Link
                    key={ep.id}
                    href={`/player/${ep.id}`}
                    onClick={(e) => {
                      if (dailyLocked) {
                        e.preventDefault();
                        router.push("/end?type=daily");
                      } else if (!canPlay) {
                        e.preventDefault();
                      }
                    }}
                    className={`kid-card k-press flex items-center gap-3 sm:gap-4 p-3 sm:p-4 ${
                      dailyLocked || !canPlay ? "opacity-60" : ""
                    }`}
                  >
                    <div
                      className={`shrink-0 ${
                        (ep.orientation || collection.orientation) === "portrait"
                          ? "w-[76px] sm:w-[96px]"
                          : "w-[120px] sm:w-[168px]"
                      }`}
                    >
                      <Cover
                        spec={coverOf(collection, ep)}
                        orientation={ep.orientation || collection.orientation}
                        className="rounded-[16px]"
                        emojiSize="text-3xl sm:text-4xl"
                        badge={`第 ${ep.no} 集`}
                        duration={canPlay ? fmtDuration(ep.duration) : undefined}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[18px] sm:text-[22px] font-semibold leading-snug text-[#263238] line-clamp-2">
                        {ep.title}
                      </div>
                      <div className="mt-1.5 sm:mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className="k-tag"
                          style={{
                            background: canPlay ? "#E8F3FF" : "#F1F5F9",
                            color: canPlay ? "#2F80ED" : "#5B6470",
                          }}
                        >
                          {canPlay ? fmtDuration(ep.duration) : "还没有内容"}
                        </span>
                        {canPlay && ep.pace !== "正常" && (
                          <span
                            className="k-tag"
                            style={{ background: "#FFF4D6", color: "#8A5A00" }}
                          >
                            {ep.pace}节奏
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center text-[22px] sm:text-[24px] shrink-0 ${
                        canPlay
                          ? "bg-[#4DA8FF] text-white shadow-[0_6px_16px_rgba(77,168,255,0.28)]"
                          : "bg-[#F1F5F9] text-[#9AA3AF]"
                      }`}
                      aria-hidden
                    >
                      {canPlay ? "▶" : "🔒"}
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="kid-card kid-card-lg px-6 py-10 sm:py-12 text-center">
              <div className="mx-auto w-20 h-20 rounded-full bg-[#E8F3FF] flex items-center justify-center text-[38px]">
                📼
              </div>
              <p className="mt-4 text-[20px] sm:text-[22px] font-semibold text-[#263238]">
                还没有分集
              </p>
              <p className="mt-1.5 text-[15px] sm:text-[16px] text-[#5B6470]">
                请前往管理后台添加分集并绑定本地视频
              </p>
              <Link href="/settings" className="k-btn k-btn-primary mt-6">
                🔒 前往家长中心
              </Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
