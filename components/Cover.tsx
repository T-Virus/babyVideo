"use client";

import { useEffect, useState } from "react";
import type { CoverSpec, Orientation } from "@/lib/data";
import { aspectOfOrientation } from "@/lib/media-aspect";

/**
 * 统一封面：
 * - 默认 16:9（竖屏视频按 9:16），圆角由外层容器控制
 * - badge 放左上角（集数/状态），duration 放右下角半透明深色胶囊（时长）
 * - footer 保留给后台管理缩略图展示绑定信息
 * - 图片回退链：当前封面（分集）→ fallbackCover（合集）→ 默认渐变 + 主视觉
 */
export function Cover({
  spec,
  fallbackCover,
  badge,
  duration,
  footer,
  className = "",
  emojiSize = "text-6xl",
  orientation,
  aspect,
  fit = "cover",
}: {
  spec: Partial<CoverSpec> | undefined;
  fallbackCover?: string;
  badge?: string;
  duration?: string;
  footer?: string;
  className?: string;
  emojiSize?: string;
  orientation?: Orientation;
  aspect?: string;
  fit?: "cover" | "contain";
}) {
  const from = spec?.from || "#FFF4D6";
  const to = spec?.to || "#FFDFB8";
  const emoji = spec?.emoji || "🎬";
  const ratio = aspect || aspectOfOrientation(orientation);
  const chain = Array.from(
    new Set([spec?.cover || "", fallbackCover || ""].filter(Boolean))
  );
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    setIdx(0);
  }, [spec?.cover, fallbackCover]);
  const activeCover = chain[idx] || "";

  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={{
        aspectRatio: ratio,
        background: `linear-gradient(135deg, ${from}, ${to})`,
      }}
    >
      {activeCover ? (
        // 真实封面图：保留原图比例，按方向/预览容器自适应展示；加载失败自动回退下一级
        <img
          key={activeCover}
          src={activeCover}
          alt=""
          className={`absolute inset-0 w-full h-full object-${fit}`}
          onError={() => setIdx((i) => Math.min(i + 1, chain.length))}
        />
      ) : (
        <>
          {/* 默认封面：柔和渐变 + 主视觉 + 装饰 */}
          <div className="absolute -left-8 -bottom-10 w-32 h-32 rounded-full bg-white/35" />
          <div className="absolute -right-6 -top-8 w-24 h-24 rounded-full bg-white/30" />
          <span className="absolute top-3 right-5 text-lg opacity-70">✨</span>
          <span className="absolute bottom-4 left-5 text-sm opacity-60">☁️</span>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={emojiSize}>{emoji}</span>
          </div>
        </>
      )}

      {badge && (
        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-[12px] bg-[#51483F]/55 text-white text-[13px] font-semibold leading-none backdrop-blur-sm">
          {badge}
        </span>
      )}
      {duration && (
        <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-[12px] bg-[#51483F]/65 text-white text-[13px] font-semibold leading-none backdrop-blur-sm">
          {duration}
        </span>
      )}
      {footer && (
        <div className="absolute bottom-0 left-0 right-0 px-3 py-1.5 bg-gradient-to-t from-black/45 to-transparent text-white text-[13px] font-semibold">
          {footer}
        </div>
      )}
    </div>
  );
}
