// ============================================================
// 本地媒体文件存储：封面与视频统一落盘，通过 /api/media 提供访问
// ============================================================

import fs from "node:fs";
import path from "node:path";
import { probeVideoDuration } from "@/lib/server/media-meta";

export const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024; // 200 MB

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v",
  ".ogg": "video/ogg",
};

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
const VIDEO_EXT = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogg"]);

export function uploadRoot(): string {
  return process.env.BABY_UPLOAD_DIR || path.join(process.cwd(), "data", "uploads");
}

export function mimeOf(filename: string): string {
  return MIME[path.extname(filename).toLowerCase()] || "application/octet-stream";
}

export function validateUpload(
  kind: "cover" | "video",
  filename: string,
  mime: string,
  size: number
): string | null {
  const ext = path.extname(filename).toLowerCase();
  // 扩展名必须在白名单内：不能仅凭客户端伪造的 Content-Type 放行 .html/.svg/.js 等危险文件
  if (kind === "cover") {
    if (!IMAGE_EXT.has(ext) || (mime && !mime.startsWith("image/"))) {
      return "仅支持 JPG/PNG/WebP/GIF 封面图片";
    }
    if (size > MAX_COVER_BYTES) return "封面图片不能超过 5MB";
  } else {
    if (!VIDEO_EXT.has(ext) || (mime && !mime.startsWith("video/"))) {
      return "仅支持 MP4/WebM/MOV/M4V/OGG 视频";
    }
    if (size > MAX_VIDEO_BYTES) return "视频文件不能超过 200MB";
  }
  if (size <= 0) return "文件内容为空";
  return null;
}

export async function saveUpload(
  kind: "cover" | "video",
  file: File
): Promise<{
  url: string;
  name: string;
  size: number;
  kind: "cover" | "video";
  durationSec: number | null;
}> {
  const ext = path.extname(file.name).toLowerCase() || (kind === "cover" ? ".jpg" : ".mp4");
  const dir = path.join(/*turbopackIgnore: true*/ uploadRoot(), kind === "cover" ? "covers" : "videos");
  fs.mkdirSync(dir, { recursive: true });
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());
  await fs.promises.writeFile(path.join(/*turbopackIgnore: true*/ dir, name), buf);
  const probed = kind === "video" ? probeVideoDuration(buf) : null;
  return {
    url: `/api/media/${kind === "cover" ? "covers" : "videos"}/${name}`,
    name: file.name,
    size: buf.length,
    kind,
    durationSec: probed !== null ? Math.max(1, Math.round(probed)) : null,
  };
}

export function resolveMediaPath(segments: string[]): string | null {
  if (segments.length === 0 || segments.length > 4) return null;
  if (segments.some((s) => !/^[a-zA-Z0-9._-]+$/.test(s) || s === ".." || s === ".")) return null;
  const root = path.resolve(/*turbopackIgnore: true*/ uploadRoot());
  const target = path.resolve(root, ...segments);
  return target.startsWith(root + path.sep) ? target : null;
}
