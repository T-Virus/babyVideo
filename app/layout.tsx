import type { Metadata } from "next";
import "./globals.css";
import { BabyProvider } from "@/lib/baby-context";
import { ContentProvider } from "@/lib/content-context";
import { ParentAuthProvider } from "@/lib/parent-auth";

export const metadata: Metadata = {
  title: "宝宝动画",
  description: "宝宝动画 - 儿童专属动画片应用（纯前端演示）",
};

// 手机端优先：禁用双指缩放，适配刘海屏安全区
export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        <ParentAuthProvider>
          <ContentProvider>
            <BabyProvider>{children}</BabyProvider>
          </ContentProvider>
        </ParentAuthProvider>
      </body>
    </html>
  );
}
