"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBaby } from "@/lib/baby-context";
import { useContent } from "@/lib/content-context";
import { coverOf } from "@/lib/data";
import { evaluate, visibleCollection, type GateContext } from "@/lib/core";
import { Cover } from "@/components/Cover";
import { KidCollectionCard } from "@/components/kid-collection-card";

/**
 * 宝宝首页（V2 极简版）：
 * 只看图、点图、播放。头部只有问候 + 家长锁入口，一行时长提示，
 * 有断点记录时优先「接着看」，4 张精选大封面，其余内容通过「看看更多动画」进入分类页。
 * 不出现搜索框、筛选标签、统计面板。
 */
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
  const {
    collections: allCollections,
    episodesOf,
    favorites,
    recent,
    loading,
    error,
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
    blockExternalLinks,
  };

  // 所有推荐都来自适龄 / 节奏 / 可播 gate，不直接展示未通过过滤的合集
  const visibleCollections = allCollections.filter((c) =>
    visibleCollection(c, gateCtx)
  );
  const visibleIds = new Set(visibleCollections.map((c) => c.id));

  const hasPlayableEpisode = (collectionId: string) => {
    const col = visibleCollections.find((c) => c.id === collectionId);
    if (!col) return false;
    return episodesOf(collectionId).some(
      (e) => evaluate(e, col, gateCtx) !== "NotVisible"
    );
  };

  // 首页只放 4 张精选卡片：优先有可播分集的合集，其余走「看看更多动画」
  const featured = [...visibleCollections]
    .sort(
      (a, b) =>
        Number(hasPlayableEpisode(b.id)) - Number(hasPlayableEpisode(a.id))
    )
    .slice(0, 4);

  // 最近播放保留全部记录，首页只突出最近一条可续播记录
  const resume = recent.find(
    (r) =>
      r.episode &&
      r.collection &&
      visibleIds.has(r.collection.id) &&
      evaluate(r.episode, r.collection, gateCtx) !== "NotVisible"
  );
  const resumeCover = resume?.collection
    ? coverOf(resume.collection, resume.episode ?? undefined)
    : null;
  const resumeDur = resume
    ? resume.durationSec > 0
      ? resume.durationSec
      : resume.episode?.duration ?? 0
    : 0;
  const resumePct =
    resume && resumeDur > 0
      ? Math.min(100, Math.round((resume.posSec / resumeDur) * 100))
      : 0;
  const resumeDone = Boolean(
    resume && (resume.completed || (resumeDur > 0 && resume.posSec >= resumeDur - 5))
  );
  const resumeSub = resume?.episode
    ? resumeDone
      ? `第 ${resume.episode.no} 集 · 已经看完啦`
      : resumePct > 0
      ? `第 ${resume.episode.no} 集 · 看到 ${resumePct}% 啦`
      : `第 ${resume.episode.no} 集`
    : "";

  const remainMin = Math.ceil(remainDailySec / 60);
  const timeHint =
    dailyLocked || remainMin <= 0
      ? "今天的动画时间用完啦，明天再来吧"
      : `今天还有 ${remainMin} 分钟动画时间`;

  const favCount = favorites.filter((id) => visibleIds.has(id)).length;
  const showLoading = loading && allCollections.length === 0;

  return (
    <main className="v-shell">
      <div className="v-wrap">
        <header className="v-home-head">
          <div className="v-hello">
            <div className="v-avatar" aria-hidden>
              🐣
            </div>
            <div>
              <small>今天也有新发现</small>
              <strong>嗨，宝贝！</strong>
            </div>
          </div>
          <Link
            href="/settings"
            className="v-parent"
            aria-label="家长入口（需要家长验证）"
          >
            🔒<span>家长</span>
          </Link>
        </header>

        <div className="v-scroll">
          {newDayNotice && (
            <button
              type="button"
              className="v-newday"
              onClick={dismissNewDay}
              aria-label="新的一天开始啦，点一下关闭提示"
            >
              <span aria-hidden>🌅</span>
              <span>新的一天开始啦，今天又可以看动画咯！</span>
              <b>知道啦</b>
            </button>
          )}

          <div className="v-hint" role="status">
            <span className="sun" aria-hidden>
              ☀️
            </span>
            <span>{timeHint}</span>
          </div>

          {resume && resume.collection && resume.episode && resumeCover && (
            <>
              <div className="v-sec">
                <h2>接着看吧</h2>
                <small>上次看到这里</small>
              </div>
              <Link
                href={
                  dailyLocked ? "/end?type=daily" : `/player/${resume.episodeId}`
                }
                className="v-resume"
              >
                <div className="v-resume-art">
                  <Cover
                    spec={resumeCover}
                    orientation={
                      resume.episode.orientation ||
                      resume.collection.orientation
                    }
                    aspect="auto"
                    fit={
                      (resume.episode.orientation ||
                        resume.collection.orientation) === "portrait"
                        ? "contain"
                        : "cover"
                    }
                    className="v-fill"
                    emojiSize="text-[46px]"
                  />
                  <span className="v-resume-badge" aria-hidden>
                    ▶
                  </span>
                  {resumePct > 0 && !resumeDone && (
                    <span
                      aria-hidden
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        bottom: 0,
                        height: 4,
                        background: "rgba(255,253,248,.55)",
                      }}
                    >
                      <i
                        style={{
                          display: "block",
                          height: "100%",
                          width: `${resumePct}%`,
                          background: "#F19C78",
                        }}
                      />
                    </span>
                  )}
                </div>
                <div className="v-resume-copy">
                  <div className="v-resume-label">
                    {resumeDone ? "再看看这个故事" : "继续上次的故事"}
                  </div>
                  <strong>{resume.collection.title}</strong>
                  <small>{resumeSub}</small>
                  <span className="v-resume-play">
                    <i aria-hidden>▶</i>
                    {resumeDone ? "再看一遍" : "继续看"}
                  </span>
                </div>
              </Link>
            </>
          )}

          <div className="v-sec" style={{ marginTop: resume ? 18 : 4 }}>
            <h2>{resume ? "挑一个喜欢的" : "今天看什么"}</h2>
            <Link
              href="/favorites"
              className="v-fav-link"
              aria-label={`我喜欢的故事${favCount > 0 ? `，${favCount} 个` : ""}`}
            >
              <span aria-hidden>★</span>
              <span>我喜欢的故事</span>
            </Link>
          </div>

          {showLoading ? (
            <div className="v-skel-grid" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i}>
                  <div className="v-skel k-skeleton" />
                  <div
                    className="k-skeleton"
                    style={{
                      height: 16,
                      width: "70%",
                      borderRadius: 99,
                      margin: "10px 4px 0",
                    }}
                  />
                </div>
              ))}
            </div>
          ) : error && allCollections.length === 0 ? (
            <section className="v-empty">
              <div className="v-empty-art" aria-hidden>
                📶
              </div>
              <h2>内容加载失败</h2>
              <p>网络好像不太顺畅，请检查网络后再试一次</p>
              <div className="v-actions">
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="k-btn k-btn-primary"
                >
                  重新加载
                </button>
              </div>
            </section>
          ) : allCollections.length === 0 ? (
            <section className="v-empty">
              <div className="v-empty-art" aria-hidden>
                🌱
              </div>
              <h2>还没有可看的动画</h2>
              <p>
                请家长进入管理后台，新建合集、添加分集并上传视频，添加后这里就会自动出现。
              </p>
              <div className="v-actions">
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="k-btn k-btn-primary"
                >
                  刷新看看
                </button>
                <Link href="/settings" className="k-btn k-btn-outline">
                  🔒 家长设置
                </Link>
              </div>
            </section>
          ) : visibleCollections.length === 0 ? (
            <section className="v-empty">
              <div className="v-empty-art" aria-hidden>
                ☁️
              </div>
              <h2>还没有适合宝宝的故事</h2>
              <p>请家长在设置里看看生日与慢节奏选项，调整后这里会自动更新。</p>
              <div className="v-actions">
                <Link href="/settings" className="k-btn k-btn-primary">
                  🔒 家长设置
                </Link>
              </div>
            </section>
          ) : (
            <>
              <div className="v-grid">
                {featured.map((c) => (
                  <KidCollectionCard
                    key={c.id}
                    collection={c}
                    count={episodesOf(c.id).length}
                    dailyLocked={dailyLocked}
                  />
                ))}
              </div>
              <Link href="/categories" className="v-more">
                <b aria-hidden>＋</b>
                看看更多动画
              </Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
