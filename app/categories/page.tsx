import { redirect } from "next/navigation";

/** 原型没有独立的分类总览屏：首页第 1 页即分类入口 */
export default function CategoriesPage() {
  redirect("/");
}
