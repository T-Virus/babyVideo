"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { getCategory, coverOf, fmtDuration, type Zone } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import { visibleCollection, evaluate, type GateContext } from "@/lib/core";
import {
  collectionResume,
  getWatchProgress,
  isProgressCompleted,
  RESUME_MIN_SEC,
  type ResumeTarget,
} from "@/lib/watch-progress";
import { Cover } from "@/components/Cover";

const ZONE_COLOR: Record<Zone, string> = {
  启蒙: "#2E8B62",
  探索: "#2F80ED",
  进阶: "#6A5AE0",
};

export default function CollectionPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { collections, episodes, episodesOf, totalDurationOf } = useContent();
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
  // 本地观看记录只在客户端读取，避免 SSR 水合不一致
  const [resume, setResume] = useState<ResumeTarget | null>(null);
  const [progressReady, setProgressReady] = useState(false);

  // 每日锁定后深链进入合集页，统一跳「今天看完啦」
  useEffect(() => {
    if (dailyLocked) router.replace("/end?type=daily");
  }, [dailyLocked, router]);

  useEffect(() => {
    if (!collection) return;
    const ctx: GateContext = {
      age,
      zone,
      dailyUsedSec,
      sessionUsedSec,
      dailyLimitSec,
      onceLimitSec,
      dailyLocked,
      paceOnly,
    };
    // 续播只在当前可见 / 可看的分集里挑，避免推荐到年龄或节奏过滤掉的分集
    const candidates = episodes.filter(
      (e) =>
        e.collectionId === collection.id &&
        evaluate(e, collection, ctx) !== "NotVisible"
    );
    setResume(collectionResume(collection.id, candidates));
    setProgressReady(true);
  }, [
    collection,
    episodes,
    age,
    zone,
    dailyUsedSec,
    sessionUsedSec,
    dailyLimitSec,
    onceLimitSec,
    dailyLocked,
    paceOnly,
  ]);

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
  const resumeEp = resume
    ? eps.find((e) => e.id === resume.episodeId && e.file && e.playable)
    : null;
  // 首屏（水合完成前）不读 localStorage，避免与服务端 HTML 不一致
  const resumeEntry =
    progressReady && resume ? getWatchProgress(resume.episodeId) : null;
  const resumePct =
    resumeEntry && resumeEntry.durationSec > 0
      ? Math.min(100, Math.round((resumeEntry.posSec / resumeEntry.durationSec) * 100))
      : 0;
  const resumeLabel =
    resume?.reason === "continue"
      ? "继续观看"
      : resume?.reason === "next"
      ? "接着看下一集"
      : resume?.reason === "rewatch"
      ? "再看一遍"
      : "开始观看";
  const resumeSub =
    resume?.reason === "continue" && resume.posSec > 0
      ? `上次看到 ${fmtDuration(resume.posSec)}`
      : resume?.reason === "continue"
      ? "从头开始看这一集"
      : resume?.reason === "next"
      ? "上一集已看完，从这一集开始"
      : resume?.reason === "rewatch"
      ? "这个合集已全部看完啦"
      : "从第一集开始看吧";

  return (
    <main className="h-[100dvh] overflow-hidden bg-[#FFF9F0] text-[#263238] flex flex-col">
      <div className="mx-auto w-full max-w-[1120px] h-full flex flex-col px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        {/* 顶栏 */}
        <header className="shrink-0 flex items-center gap-3">
          <Link href="/" className="k-icon-btn" aria-label="返回首页">
            ←
          </Link>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[#9AA3AF]">合集详情</div>
            <div className="text-[15px] sm:text-[17px] font-semibold text-[#5B6470] truncate">
              {cat?.emoji} {cat?.name}
            </div>
          </div>
        </header>

        {/* 紧凑合集信息：与小屏一屏内的选集列表共存，不占用过多空间 */}
        <section className="shrink-0 kid-card mt-3 p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
          <div
            className={`shrink-0 ${
              collection.orientation === "portrait"
                ? "w-[54px] sm:w-[68px]"
                : "w-[104px] sm:w-[148px]"
            }`}
          >
            <Cover
              spec={collection}
              orientation={collection.orientation}
              className="rounded-[14px]"
              emojiSize="text-3xl sm:text-5xl"
            />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-[20px] sm:text-[26px] font-bold leading-tight truncate">
              {collection.title}
            </h1>
            <p className="mt-0.5 text-[14px] sm:text-[15px] leading-snug text-[#5B6470] line-clamp-1">
              {collection.desc || "适合宝宝的动画合集"}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1 sm:gap-1.5">
              {cat && (
                <span
                  className="k-tag !text-[12px] !px-2 !py-0.5"
                  style={{ background: "#E8F3FF", color: "#2F80ED" }}
                >
                  {cat.emoji} {cat.name}
                </span>
              )}
              {collection.zones.map((z) => (
                <span
                  key={z}
                  className="k-tag !text-[12px] !px-2 !py-0.5"
                  style={{ background: `${ZONE_COLOR[z]}1A`, color: ZONE_COLOR[z] }}
                >
                  {z}档
                </span>
              ))}
              {collection.pace !== "正常" && (
                <span
                  className="k-tag !text-[12px] !px-2 !py-0.5"
                  style={{ background: "#FFF4D6", color: "#8A5A00" }}
                >
                  {collection.pace}节奏
                </span>
              )}
              <span
                className="k-tag !text-[12px] !px-2 !py-0.5"
                style={{ background: "#F4F7FB", color: "#5B6470" }}
              >
                共 {eps.length} 集{totalSec > 0 ? ` · ${fmtDuration(totalSec)}` : ""}
              </span>
            </div>
          </div>
        </section>

        {/* 继续观看：本机记录上次看到哪一集、哪一秒，一键直达 */}
        {resumeEp && (
          <Link
            href={`/player/${resumeEp.id}`}
            onClick={(e) => {
              if (dailyLocked) {
                e.preventDefault();
                router.push("/end?type=daily");
              }
            }}
            className="shrink-0 kid-card k-press mt-3 p-3 flex items-center gap-3 bg-[#E8F3FF] border-2 border-[#4DA8FF]"
          >
            <div
              className={`shrink-0 ${
                (resumeEp.orientation || collection.orientation) === "portrait"
                  ? "w-[46px]"
                  : "w-[82px] sm:w-[104px]"
              }`}
            >
              <Cover
                spec={coverOf(collection, resumeEp)}
                orientation={resumeEp.orientation || collection.orientation}
                className="rounded-[12px]"
                emojiSize="text-2xl sm:text-3xl"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] sm:text-[13px] font-bold text-[#2F80ED]">
                ⏱ {resumeLabel}
              </div>
              <div className="text-[17px] sm:text-[20px] font-bold leading-snug text-[#263238] truncate">
                第 {resumeEp.no} 集 · {resumeEp.title}
              </div>
              <div className="text-[13px] sm:text-[14px] font-semibold text-[#5B6470]">
                {resumeSub}
              </div>
              {resumePct > 0 && (
                <div className="mt-1.5 h-1.5 rounded-full bg-white/80 overflow-hidden">
                  <div
                    className="h-full bg-[#4DA8FF] rounded-full"
                    style={{ width: `${resumePct}%` }}
                  />
                </div>
              )}
            </div>
            <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#4DA8FF] text-white flex items-center justify-center text-[22px] shrink-0 shadow-[0_6px_16px_rgba(77,168,255,0.28)]">
              ▶
            </span>
          </Link>
        )}

        {/* 选集：紧凑卡片 + 固定区域内部滚动，避免整页列表过长 */}
        <section className="mt-4 flex-1 min-h-0 flex flex-col">
          <div className="shrink-0 flex items-baseline justify-between gap-2 mb-2">
            <h2 className="text-[18px] sm:text-[22px] font-bold leading-tight text-[#263238]">
              选一集
            </h2>
            <span className="text-[13px] sm:text-[14px] font-semibold text-[#5B6470]">
              共 {eps.length} 集 · 可拖动进度 / 自动下一集
            </span>
          </div>

          {eps.length > 0 ? (
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pb-1">
                {eps.map((ep) => {
                  const canPlay = Boolean(ep.file && ep.playable);
                  const saved = progressReady ? getWatchProgress(ep.id) : null;
                  const done = isProgressCompleted(saved);
                  const inProgress = Boolean(
                    saved && !done && saved.posSec >= RESUME_MIN_SEC
                  );
                  const epPct =
                    saved && saved.durationSec > 0
                      ? Math.min(100, Math.round((saved.posSec / saved.durationSec) * 100))
                      : 0;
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
                      className={`kid-card k-press relative flex items-center gap-2.5 p-2 ${
                        dailyLocked || !canPlay ? "opacity-60" : ""
                      } ${inProgress ? "border-2 border-[#4DA8FF] bg-[#F5FAFF]" : ""}`}
                    >
                      <div
                        className={`shrink-0 ${
                          (ep.orientation || collection.orientation) === "portrait"
                            ? "w-[42px]"
                            : "w-[76px] sm:w-[92px]"
                        }`}
                      >
                        <Cover
                          spec={coverOf(collection, ep)}
                          orientation={ep.orientation || collection.orientation}
                          className="rounded-[12px]"
                          emojiSize="text-2xl"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[15px] sm:text-[17px] font-semibold leading-snug text-[#263238] truncate">
                          {ep.title}
                        </div>
                        <div className="mt-0.5 text-[12px] sm:text-[13px] font-semibold text-[#5B6470] flex flex-wrap items-center gap-1.5">
                          <span>第 {ep.no} 集</span>
                          <span>
                            {canPlay ? fmtDuration(ep.duration) : "还没有内容"}
                          </span>
                          {done && (
                            <span className="text-[#2E8B62]">✓ 已看完</span>
                          )}
                          {inProgress && (
                            <span className="text-[#2F80ED]">
                              上次看到 {fmtDuration(saved!.posSec)}
                            </span>
                          )}
                        </div>
                        {inProgress && (
                          <div className="mt-1 h-1.5 rounded-full bg-[#E8F3FF] overflow-hidden">
                            <div
                              className="h-full bg-[#4DA8FF] rounded-full"
                              style={{ width: `${epPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                      <span
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center text-[18px] shrink-0 ${
                          canPlay
                            ? "bg-[#4DA8FF] text-white shadow-[0_4px_12px_rgba(77,168,255,0.28)]"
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
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto">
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
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
