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
  启蒙: "#1dd1a1",
  探索: "#ff9f43",
  进阶: "#54a0ff",
};

export default function CollectionPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { collections, episodesOf, boundCountOf, totalDurationOf } = useContent();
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
      <main className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-3">😕</div>
          <p className="text-gray-500 mb-4">找不到这个合集</p>
          <Link href="/" className="text-orange-500 font-bold">
            返回首页
          </Link>
        </div>
      </main>
    );
  }

  if (!visibleCollection(collection, gateCtx)) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-3">🔒</div>
          <p className="text-gray-500 mb-4">这个合集暂时不能看</p>
          <Link href="/" className="text-orange-500 font-bold">
            返回首页
          </Link>
        </div>
      </main>
    );
  }

  const cat = getCategory(collection.cat[0]);
  const eps = episodesOf(collection.id);
  const bound = boundCountOf(collection.id);
  const totalSec = totalDurationOf(collection.id);

  return (
    <main className="min-h-screen bg-[#fdf7ef] px-3 sm:px-6 lg:px-8 py-3 sm:py-5 lg:py-6 max-w-5xl mx-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* 顶栏 */}
      <header className="flex items-center gap-3 mb-3 sm:mb-5">
        <Link
          href="/"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white flex items-center justify-center text-xl sm:text-2xl font-bold shrink-0"
          aria-label="返回首页"
        >
          ←
        </Link>
        <div>
          <div className="text-[11px] sm:text-xs text-gray-400">合集详情</div>
          <div className="font-extrabold text-base sm:text-xl">
            {cat?.emoji} {cat?.name}
          </div>
        </div>
      </header>

      {/* 合集大封面 + 简介 */}
      <section className="kid-card bg-white overflow-hidden">
        <Cover
          spec={collection}
          className="aspect-video sm:aspect-[21/9]"
          emojiSize="text-6xl sm:text-8xl"
          badge={`${eps.length} 集`}
          footer={`已绑定 ${bound}/${eps.length}`}
        />
        <div className="p-4 sm:p-7">
          <h1 className="text-xl sm:text-3xl font-extrabold">{collection.title}</h1>
          <p className="text-gray-500 text-xs sm:text-base mt-2 leading-relaxed">
            {collection.desc}
          </p>
          <div className="flex flex-wrap gap-1.5 sm:gap-2 mt-3 sm:mt-4 text-[11px] sm:text-xs font-bold">
            {collection.zones.map((z) => (
              <span
                key={z}
                className="px-2.5 py-1 rounded-full"
                style={{ color: ZONE_COLOR[z], background: `${ZONE_COLOR[z]}1a` }}
              >
                {z}档
              </span>
            ))}
            <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-500">
              {collection.minAge}~{collection.maxAge} 月龄
            </span>
            {collection.pace !== "正常" && (
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-500">
                {collection.pace}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-orange-50 text-orange-500">
              共 {eps.length} 集 · {fmtDuration(totalSec)}
            </span>
          </div>
        </div>
      </section>

      {/* 分集列表 */}
      <section className="mt-5 sm:mt-7">
        <h2 className="text-lg sm:text-2xl font-extrabold text-gray-600 mb-3 sm:mb-4">
          📺 选一集开始看
        </h2>

        <div className="space-y-2.5 sm:space-y-3.5">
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
                className={`kid-card bg-white flex items-center gap-2.5 sm:gap-5 p-2.5 sm:p-4 ${
                  dailyLocked || !canPlay ? "opacity-50 grayscale" : ""
                }`}
              >
                <div className="w-24 sm:w-40 shrink-0 rounded-xl overflow-hidden">
                  <Cover
                    spec={coverOf(collection, ep)}
                    emojiSize="text-3xl sm:text-4xl"
                    badge={`第 ${ep.no} 集`}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-sm sm:text-xl leading-snug line-clamp-2">
                    第 {ep.no} 集 · {ep.title}
                  </div>
                  <div className="text-[11px] sm:text-sm text-gray-400 mt-1.5 sm:mt-2 flex flex-wrap gap-2">
                    <span>
                      {canPlay ? fmtDuration(ep.duration) : "还没有内容"}
                    </span>
                    {ep.pace !== "正常" && (
                      <span className="text-blue-500 font-bold">{ep.pace}</span>
                    )}
                  </div>
                </div>
                <span
                  className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-lg sm:text-2xl shrink-0 ${
                    canPlay
                      ? "bg-orange-400 text-white"
                      : "bg-gray-100 text-gray-400"
                  }`}
                >
                  {canPlay ? "▶" : "🔒"}
                </span>
              </Link>
            );
          })}
        </div>

        {eps.length === 0 && (
          <div className="text-center text-gray-400 py-16">
            <div className="text-5xl mb-2">📼</div>
            这个合集还没有分集，家长可在管理后台绑定本地视频
          </div>
        )}
      </section>
    </main>
  );
}
