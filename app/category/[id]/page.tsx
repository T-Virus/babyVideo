"use client";

import { useParams } from "next/navigation";
import KidCategoryScreen from "@/components/kid-proto/category-screen";

/**
 * 分类页：所有尺寸共用同一套 prototype 分类屏（sub-screen + paper-panel + 合集卡），
 * 窄屏竖屏由舞台内部响应式重排为两列可滚动布局。
 */
export default function CategoryPage() {
  const params = useParams<{ id: string }>();
  return <KidCategoryScreen catId={decodeURIComponent(params.id || "")} />;
}
