"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useBaby } from "@/lib/baby-context";
import { useContent } from "@/lib/content-context";
import { getCategory } from "@/lib/data";
import { visibleCollection, type GateContext } from "@/lib/core";
import { KidCollectionCard } from "@/components/kid-collection-card";

/**
 * 分类下的动画列表：只呈现该分类已有且通过年龄 / 节奏 / 可播 gate 的合集。
 * 每张卡片都是真实封面 + 短标题，整卡可点进入合集详情。
 */
export default function CategoryPage() {
  const params = useParams<{ id: string }>();
  const category = getCategory(params.id);
  const { age, zone, dailyUsedSec, dailyLimitSec, onceLimitSec, sessionUsedSec, paceOnly, blockExternalLinks, dailyLocked } =
    useBaby();
  const { collections, episodesOf, loading } = useContent();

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
  const visible = collections.filter(
    (c) => c.cat.includes(params.id) && visibleCollection(c, gateCtx)
  );
  const showLoading = loading && collections.length === 0;

  if (!category) {
    return (
      <main className="v-shell">
        <div className="v-wrap">
          <header className="v-sub-head">
            <Link href="/categories" className="v-back" aria-label="返回分类">
              ‹
            </Link>
            <div>
              <h1>找不到这个分类</h1>
              <small>换一个看看吧</small>
            </div>
          </header>
          <div className="v-scroll">
            <section className="v-empty">
              <div className="v-empty-art" aria-hidden>
                ☁️
              </div>
              <h2>这里没有故事</h2>
              <p>回到分类页，点一个喜欢的图案吧。</p>
              <div className="v-actions">
                <Link href="/categories" className="k-btn k-btn-primary">
                  去选分类
                </Link>
              </div>
            </section>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="v-shell">
      <div className="v-wrap">
        <header className="v-sub-head">
          <Link href="/categories" className="v-back" aria-label="返回分类">
            ‹
          </Link>
          <div>
            <h1>
              <span aria-hidden style={{ marginRight: 6 }}>
                {category.emoji}
              </span>
              {category.name}
            </h1>
            <small>选一个故事来看看</small>
          </div>
        </header>
        <div className="v-scroll">
          {showLoading ? (
            <div className="v-skel-grid" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="v-skel k-skeleton" />
              ))}
            </div>
          ) : visible.length > 0 ? (
            <div className="v-grid v-grid-browse">
              {visible.map((c) => (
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
                ☁️
              </div>
              <h2>这里还没有合适的故事</h2>
              <p>可以换一个分类看看，或请家长在设置里调整生日与慢节奏选项。</p>
              <div className="v-actions">
                <Link href="/categories" className="k-btn k-btn-primary">
                  换个分类
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
