import type { CoverSpec } from "@/lib/data";

export function Cover({
  spec,
  badge,
  footer,
  className = "",
  emojiSize = "text-6xl",
}: {
  spec: CoverSpec;
  badge?: string;
  footer?: string;
  className?: string;
  emojiSize?: string;
}) {
  return (
    <div
      className={`relative w-full aspect-video overflow-hidden ${className}`}
      style={{
        background: `linear-gradient(135deg, ${spec.from}, ${spec.to})`,
      }}
    >
      {spec.cover ? (
        // 真实视频封面图（cover 字段有值时优先展示）
        <img
          src={spec.cover}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <>
          {/* 内置演示封面：渐变 + 主视觉 + 装饰 */}
          <div className="absolute -left-8 -bottom-10 w-32 h-32 rounded-full bg-white/25" />
          <div className="absolute -right-6 -top-8 w-24 h-24 rounded-full bg-white/20" />
          <span className="absolute top-3 right-5 text-lg opacity-60">✨</span>
          <span className="absolute bottom-4 left-5 text-sm opacity-50">☁️</span>
          <div className="absolute inset-0 flex items-center justify-center">
            <span
              className={`${emojiSize}`}
            >
              {spec.emoji}
            </span>
          </div>
        </>
      )}

      {badge && (
        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/35 text-white text-xs font-bold backdrop-blur-sm">
          {badge}
        </span>
      )}
      {footer && (
        <div className="absolute bottom-0 left-0 right-0 px-3 py-1.5 bg-gradient-to-t from-black/45 to-transparent text-white text-xs font-bold">
          {footer}
        </div>
      )}
    </div>
  );
}
