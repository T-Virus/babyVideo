"use client";

import Link from "next/link";
import { useBaby } from "@/lib/baby-context";
import { useContent } from "@/lib/content-context";
import { visibleCollection, type GateContext } from "@/lib/core";
import { KidCollectionCard } from "@/components/kid-collection-card";

/**
 * 我喜欢的故事（收藏）：一个简单的收藏列表，不做多层收藏管理。
 * 收藏数据仍读写原有 /api/me/favorites（content-context）。
 */
export default function FavoritesPage() {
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
  const { collections, episodesOf, favorites, loading } = useContent();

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
  const visible = collections.filter((c) => visibleCollection(c, gateCtx));
  const favVisible = favorites
    .map((id) => visible.find((c) => c.id === id))
    .filter((c): c is (typeof visible)[number] => Boolean(c));
  const showLoading = loading && collections.length === 0;

  return (
    <main className="v-shell">
      <div className="v-wrap">
        <header className="v-sub-head">
          <Link href="/" className="v-back" aria-label="返回首页">
            ‹
          </Link>
          <div>
            <h1>我喜欢的故事</h1>
            <small>收藏起来的动画</small>
          </div>
        </header>
        <div className="v-scroll">
          {showLoading ? (
            <div className="v-skel-grid" aria-hidden="true">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="v-skel k-skeleton" />
              ))}
            </div>
          ) : favVisible.length > 0 ? (
            <div className="v-grid v-grid-browse">
              {favVisible.map((c) => (
                <KidCollectionCard
                  key={c.id}
                  collection={c}
                  count={episodesOf(c.id).length}
                  dailyLocked={dailyLocked}
                />
              ))}
            </div>
          ) : (
            <section className="v-empty">
              <div className="v-empty-art" aria-hidden>
                ⭐
              </div>
              <h2>还没有喜欢的故事</h2>
              <p>点开喜欢的动画，按一下星星就能收藏啦。</p>
              <div className="v-actions">
                <Link href="/" className="k-btn k-btn-primary">
                  去挑一个故事
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
