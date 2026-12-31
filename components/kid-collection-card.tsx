"use client";

import Link from "next/link";
import type { Collection } from "@/lib/data";
import { Cover } from "@/components/Cover";

/**
 * 宝宝端大封面卡片（V2 极简版）：
 * 2 列大封面，整卡可点；触控区域 ≥ 150×150；真实封面缺失时由 Cover 统一回退，不拉伸。
 */
export function KidCollectionCard({
  collection,
  count,
  dailyLocked = false,
}: {
  collection: Collection;
  count: number;
  dailyLocked?: boolean;
}) {
  return (
    <Link
      href={dailyLocked ? "/end?type=daily" : `/collection/${collection.id}`}
      className="v-card"
    >
      <div className="v-card-cover">
        <Cover
          spec={collection}
          orientation={collection.orientation}
          aspect="auto"
          fit={collection.orientation === "portrait" ? "contain" : "cover"}
          className="v-fill"
          emojiSize="text-[56px]"
        />
        {dailyLocked && (
          <span className="v-card-lock">
            <span aria-hidden>🌙</span>
            今天看完啦
          </span>
        )}
      </div>
      <span className="v-card-title">{collection.title}</span>
      <span className="v-card-sub">{count > 0 ? `${count} 个故事` : "待更新"}</span>
    </Link>
  );
}
