"use client";

import Link from "next/link";
import { CATEGORIES } from "@/lib/data";

// 七类内容分类的柔和底色（低饱和辅助色，仅用于封面 / 分类底，不做状态编码）
const CAT_COLOR: Record<string, string> = {
  habit: "#E3F0E2",
  emotion: "#F8E3E7",
  math: "#FFF0CC",
  language: "#EEE8F8",
  science: "#E0EFF4",
  art: "#F8E8D8",
  soothe: "#E6EAFA",
};

/**
 * 动画分类（V2 极简版）：七个分类保留，大图标 + 一个短标题，不显示长说明。
 * 分类只是可选入口，不是首页必经步骤；进入分类后只展示该分类内通过 gate 的合集。
 */
export default function CategoriesPage() {
  return (
    <main className="v-shell">
      <div className="v-wrap">
        <header className="v-sub-head">
          <Link href="/" className="v-back" aria-label="返回首页">
            ‹
          </Link>
          <div>
            <h1>想看哪一种？</h1>
            <small>点一个图案就好</small>
          </div>
        </header>
        <div className="v-scroll">
          <nav className="v-cat-grid" aria-label="动画分类">
            {CATEGORIES.map((c) => (
              <Link
                key={c.id}
                href={`/category/${c.id}`}
                className="v-cat-card"
                style={{ background: CAT_COLOR[c.id] || "#E3F0E2" }}
              >
                <span className="v-cat-icon" aria-hidden>
                  {c.emoji}
                </span>
                <strong>{c.name}</strong>
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </main>
  );
}
