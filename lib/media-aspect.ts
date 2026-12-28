// ============================================================
// 多尺寸 / 多设备视频展示工具（Web 管理后台与儿童端共用）
// ============================================================

import type { Orientation } from "@/lib/data";

export type PreviewDevice = "phone" | "tablet" | "wide" | "native";

export const PREVIEW_DEVICES: {
  id: PreviewDevice;
  label: string;
  short: string;
  ratio: string;
  size: string;
}[] = [
  { id: "phone", label: "📱 手机竖屏", short: "手机", ratio: "9 / 16", size: "390 × 844" },
  { id: "tablet", label: "▭ 平板", short: "平板", ratio: "4 / 3", size: "1024 × 768" },
  { id: "wide", label: "🖥️ 横屏大屏", short: "横屏", ratio: "16 / 9", size: "1920 × 1080" },
  { id: "native", label: "🎞️ 原片比例", short: "原片", ratio: "", size: "自动" },
];

export function aspectOfOrientation(o?: Orientation): string {
  return o === "portrait" ? "9 / 16" : "16 / 9";
}

export function orientationLabel(o?: Orientation): string {
  return o === "portrait" ? "竖屏 9:16" : "横屏 16:9";
}

export function suggestOrientation(width: number, height: number): Orientation {
  return height > width * 1.05 ? "portrait" : "landscape";
}

export function ratioLabel(width: number, height: number): string {
  if (!width || !height) return "未知";
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(Math.round(width), Math.round(height));
  const w = Math.round(width / g);
  const h = Math.round(height / g);
  if (w <= 32 && h <= 32) return `${w}:${h}`;
  const r = width / height;
  if (r > 1.7) return "≈16:9";
  if (r > 1.2) return "≈4:3";
  if (r > 0.85) return "≈1:1";
  if (r > 0.65) return "≈3:4";
  return "≈9:16";
}

export interface VideoMeta {
  width: number;
  height: number;
  duration: number | null;
  orientation: Orientation;
  ratio: string;
}

// 浏览器端读取视频真实宽高与时长（用于上传后自动推荐播放方向、后台多尺寸预览）
export function probeVideoMeta(file: File): Promise<VideoMeta | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    let done = false;
    const finish = (meta: VideoMeta | null) => {
      if (done) return;
      done = true;
      v.removeAttribute("src");
      v.load();
      URL.revokeObjectURL(url);
      resolve(meta);
    };
    const timer = setTimeout(() => finish(null), 8000);
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      const width = v.videoWidth || 0;
      const height = v.videoHeight || 0;
      if (!width || !height) return finish(null);
      finish({
        width,
        height,
        duration: Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null,
        orientation: suggestOrientation(width, height),
        ratio: ratioLabel(width, height),
      });
    };
    v.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    v.src = url;
  });
}
