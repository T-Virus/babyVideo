"use client";

import KidCategoryScreen from "@/components/kid-proto/category-screen";

/**
 * 我的收藏：与分类页同一套 prototype 分类屏（紧凑卡片），
 * 窄屏竖屏同样由舞台响应式适配。
 */
export default function FavoritesPage() {
  return <KidCategoryScreen catId="favorites" />;
}
