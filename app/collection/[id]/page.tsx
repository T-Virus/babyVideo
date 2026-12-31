"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { fmtDuration, getCategory } from "@/lib/data";
import { useContent } from "@/lib/content-context";
import {
  visibleCollection,
  evaluate,
  episodeRanges,
  episodeRangeIndexOfNo,
  type GateContext,
} from "@/lib/core";
import {
  collectionResume,
  getActiveRange,
  lastPlayedEpisode,
  RESUME_MIN_SEC,
  setActiveRange,
  type ResumeTarget,
} from "@/lib/watch-progress";
import { Cover } from "@/components/Cover";
import { KidEpisodeSheet } from "@/components/kid-episode-sheet";

/**
 * 合集详情（V2 极简版）：
 * 大封面 + 短标题 + 一行介绍 + 唯一主 CTA（开始看 / 继续看）+ 星形收藏；
 * 最近 3 个分集用图像小卡片呈现，更多分集收进抽屉式选集面板。
 * 续播、收藏、选集分段与每日限额逻辑全部沿用现有实现。
 */
export default function CollectionPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    collections,
    episodes,
    episodesOf,
    totalDurationOf,
    favorites,
    toggleFavorite,
  } = useContent();
  const collection = collections.find((c) => c.id === params.id);
  const {
    age,
    zone,
    dailyUsedSec,
    dailyLimitSec,
    onceLimitSec,
    sessionUsedSec,
    paceOnly,
    blockExternalLinks,
    dailyLocked,
  } = useBaby();

  // 本地观看记录只在客户端读取，避免 SSR 水合不一致
  const [resume, setResume] = useState<ResumeTarget | null>(null);
  const [progressReady, setProgressReady] = useState(false);
  const [activeRange, setActiveRangeState] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  const eps = useMemo(() => episodesOf(params.id), [episodesOf, params.id]);
  const ranges = useMemo(() => episodeRanges(eps), [eps]);

  // 最近一次播放回显（首屏水合前不读 localStorage）
  const lastPlayed = useMemo(
    () =>
      progressReady && collection
        ? lastPlayedEpisode(collection.id, eps)
        : null,
    [collection, eps, progressReady]
  );
  const resumeEp = resume
    ? eps.find((e) => e.id === resume.episodeId && e.file && e.playable)
    : null;

  // 切换合集时重置面板状态
  useEffect(() => {
    setSheetOpen(false);
  }, [params.id]);

  // 分段初始定位：手动选过则恢复；否则按上次播放的续播分集定位，无记录则「全部」
  useEffect(() => {
    if (!progressReady) return;
    const saved = getActiveRange(params.id);
    if (saved !== null) {
      setActiveRangeState(saved);
    } else if (lastPlayed && resumeEp) {
      const idx = episodeRangeIndexOfNo(ranges, resumeEp.no);
      setActiveRangeState(idx >= 0 ? idx + 1 : 0);
    } else {
      setActiveRangeState(0);
    }
  }, [params.id, progressReady, lastPlayed, resumeEp, ranges]);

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
      blockExternalLinks,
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
    blockExternalLinks,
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
    blockExternalLinks,
  };

  if (dailyLocked) return null;

  if (!collection) {
    return (
      <main className="v-shell">
        <div className="v-wrap">
          <header className="v-sub-head">
            <Link href="/" className="v-back" aria-label="返回首页">
              ‹
            </Link>
            <div>
              <h1>找不到这个合集</h1>
              <small>可能已被删除或链接有误</small>
            </div>
          </header>
          <div className="v-scroll">
            <section className="v-empty">
              <div className="v-empty-art" aria-hidden>
                😕
              </div>
              <h2>这个合集不见了</h2>
              <p>回到首页，挑一个别的故事吧。</p>
              <div className="v-actions">
                <Link href="/" className="k-btn k-btn-primary">
                  返回首页
                </Link>
              </div>
            </section>
          </div>
        </div>
      </main>
    );
  }

  if (!visibleCollection(collection, gateCtx)) {
    return (
      <main className="v-shell">
        <div className="v-wrap">
          <header className="v-sub-head">
            <Link href="/" className="v-back" aria-label="返回首页">
              ‹
            </Link>
            <div>
              <h1>这个合集暂时不能看</h1>
              <small>换个适合宝宝的动画吧</small>
            </div>
          </header>
          <div className="v-scroll">
            <section className="v-empty">
              <div className="v-empty-art" aria-hidden>
                🔒
              </div>
              <h2>现在还不能看哦</h2>
              <p>请家长在设置里看看生日与慢节奏选项，或者回首页挑一个故事。</p>
              <div className="v-actions">
                <Link href="/" className="k-btn k-btn-primary">
                  返回首页
                </Link>
              </div>
            </section>
          </div>
        </div>
      </main>
    );
  }

  const isFav = favorites.includes(collection.id);
  const totalSec = totalDurationOf(collection.id);
  const categoryNames = collection.cat
    .map((id) => getCategory(id)?.name)
    .filter(Boolean)
    .join(" · ");
  const desc = collection.desc || "适合宝宝的动画合集";

  // 主 CTA 文案：真实续播位置 >= 3 秒时才显示「继续看」
  const resumePos =
    resumeEp && resume && resume.episodeId === resumeEp.id ? resume.posSec : 0;
  const canResume = Boolean(resumeEp) && resumePos >= RESUME_MIN_SEC;
  const ctaLabel = canResume ? "继续看" : "开始看";

  const canPlayEp = (id: string) => {
    const ep = eps.find((e) => e.id === id);
    return Boolean(ep && ep.file && ep.playable && evaluate(ep, collection, gateCtx) !== "NotVisible");
  };
  const quickEps = eps.slice(0, 3);

  return (
    <main className="v-shell">
      <div className="v-wrap">
        <div className="v-coll-top">
          <Link href="/" className="v-round-btn" aria-label="返回首页">
            ‹
          </Link>
          <button
            type="button"
            onClick={() => void toggleFavorite(collection.id)}
            className={`v-round-btn ${isFav ? "star-on" : ""}`}
            aria-label={isFav ? "取消收藏" : "收藏故事"}
            aria-pressed={isFav}
          >
            {isFav ? "★" : "☆"}
          </button>
        </div>

        <div className="v-coll-scroll">
          <div className="v-coll-art">
            <Cover
              spec={collection}
              orientation={collection.orientation}
              aspect="auto"
              fit={collection.orientation === "portrait" ? "contain" : "cover"}
              className="v-fill"
              emojiSize="text-[92px]"
            />
          </div>

          <h1 className="v-coll-name">{collection.title}</h1>
          <p className="v-coll-desc" title={desc}>
            {desc}
          </p>
          <div className="v-pills">
            {categoryNames && <span className="v-pill">{categoryNames}</span>}
            <span className="v-pill">共 {eps.length} 集</span>
            {totalSec > 0 && (
              <span className="v-pill">{fmtDuration(totalSec)}</span>
            )}
          </div>

          <Link
            href={resumeEp ? `/player/${resumeEp.id}` : "#"}
            onClick={(e) => {
              if (!resumeEp) e.preventDefault();
            }}
            aria-disabled={!resumeEp}
            aria-label={resumeEp ? `${ctaLabel} ${collection.title}` : "暂时没有可以看的故事"}
            className="v-cta"
          >
            <span aria-hidden>▶</span>
            {resumeEp ? ctaLabel : "暂时不能看"}
          </Link>
          {lastPlayed && (
            <div className="v-resume-note">
              上次看到第 {lastPlayed.no} 集
              {lastPlayed.posSec > 0 ? ` · ${fmtDuration(lastPlayed.posSec)}` : ""}
            </div>
          )}

          {eps.length > 0 ? (
            <>
              <div className="v-ep-head">
                <strong>也可以挑一个故事</strong>
                <small>点图片播放</small>
              </div>
              <div className="v-ep-grid3">
                {quickEps.map((ep) => {
                  const playable = canPlayEp(ep.id);
                  const inner = (
                    <>
                      <span className="v-ep-pic">
                        <Cover
                          spec={{
                            cover: ep.cover || collection.cover,
                            emoji: ep.emoji || collection.emoji,
                            from: ep.from || collection.from,
                            to: ep.to || collection.to,
                          }}
                          orientation={ep.orientation || collection.orientation}
                          aspect="auto"
                          fit="cover"
                          className="v-fill"
                          emojiSize="text-[32px]"
                        />
                      </span>
                      <strong>{ep.title}</strong>
                      <small>第 {ep.no} 集</small>
                    </>
                  );
                  return playable ? (
                    <Link
                      key={ep.id}
                      href={`/player/${ep.id}`}
                      className="v-ep-mini"
                      aria-label={`播放第 ${ep.no} 集 · ${ep.title}`}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div
                      key={ep.id}
                      className="v-ep-mini"
                      style={{ opacity: 0.6 }}
                      aria-disabled="true"
                      aria-label={`第 ${ep.no} 集 · ${ep.title}，暂不可看`}
                    >
                      {inner}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                className="v-all-ep"
                onClick={() => setSheetOpen(true)}
              >
                看更多故事（共 {eps.length} 集）
                <span aria-hidden>↓</span>
              </button>
            </>
          ) : (
            <section className="v-empty" style={{ marginTop: 22 }}>
              <div className="v-empty-art" aria-hidden>
                📼
              </div>
              <h2>还没有分集</h2>
              <p>请家长进入管理后台，为这个合集添加分集并绑定视频。</p>
              <div className="v-actions">
                <Link href="/settings" className="k-btn k-btn-primary">
                  🔒 家长设置
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>

      <KidEpisodeSheet
        open={sheetOpen && Boolean(collection)}
        onClose={() => setSheetOpen(false)}
        collection={collection}
        episodes={eps}
        currentEpisodeId={resumeEp?.id}
        initialRange={Math.min(activeRange, ranges.length)}
        onRangeChange={(idx) => {
          setActiveRangeState(idx);
          setActiveRange(params.id, idx);
        }}
      />
    </main>
  );
}
