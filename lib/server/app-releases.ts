// ============================================================
// 应用安装包存储与下载响应：落盘到 data/uploads/apps/<platform>/，
// 下载接口支持 Range / HEAD，文件名与类型按平台规范化
// ============================================================

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import {
  appPlatformMeta,
  type AppPlatform,
} from "@/lib/app-release";
import type { AppReleaseRecord } from "@/lib/server/db";
import { uploadRoot } from "@/lib/server/upload";

export const MAX_APP_BYTES = 500 * 1024 * 1024; // 500 MB

export function appFilesDir(platform?: AppPlatform): string {
  const base = path.join(uploadRoot(), "apps");
  return platform ? path.join(base, platform) : base;
}

export function validateAppFileName(platform: AppPlatform, filename: string): string | null {
  const meta = appPlatformMeta(platform);
  const ext = path.extname(filename || "").toLowerCase();
  if (!ext || !meta.extensions.includes(ext)) {
    return `${meta.label}仅支持 ${meta.extensions.join(" / ")} 安装包`;
  }
  return null;
}

export function validateAppSize(size: number): string | null {
  if (!Number.isFinite(size) || size <= 0) return "安装包内容为空";
  if (size > MAX_APP_BYTES) {
    return `安装包不能超过 ${Math.round(MAX_APP_BYTES / 1024 / 1024)}MB`;
  }
  return null;
}

export function sanitizeFileName(name: string): string {
  const base = path.basename(name || "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (base || "app-package").slice(0, 120);
}

/** 保存上传的安装包，返回相对 uploadRoot 的路径、大小与 SHA-256 */
export async function saveAppPackage(
  platform: AppPlatform,
  file: File
): Promise<{ fileName: string; filePath: string; size: number; sha256: string }> {
  const fileName = sanitizeFileName(file.name);
  const ext = path.extname(fileName).toLowerCase();
  const dir = appFilesDir(platform);
  fs.mkdirSync(dir, { recursive: true });
  const stored = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}${ext}`;
  const abs = path.join(dir, stored);
  const buf = Buffer.from(await file.arrayBuffer());
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  await fs.promises.writeFile(abs, buf);
  return {
    fileName,
    filePath: path.posix.join("apps", platform, stored),
    size: buf.length,
    sha256,
  };
}

/** 解析本地安装包绝对路径，阻止目录穿越 */
export function resolveAppPackagePath(filePath: string): string | null {
  if (!filePath) return null;
  const root = path.resolve(/*turbopackIgnore: true*/ uploadRoot());
  const target = path.resolve(root, filePath);
  if (!target.startsWith(root + path.sep)) return null;
  return target;
}

export function deleteAppPackageFile(filePath: string): void {
  const abs = resolveAppPackagePath(filePath);
  if (!abs) return;
  fs.promises.unlink(abs).catch(() => {
    /* 文件已不存在时忽略 */
  });
}

function asciiFileName(release: AppReleaseRecord): string {
  const meta = appPlatformMeta(release.platform);
  const ext = path.extname(release.fileName || "").toLowerCase() || meta.ext;
  const safeVersion = (release.versionName || "0").replace(/[^0-9A-Za-z._-]/g, "_");
  return `babyvideo-${release.platform}-v${safeVersion}${ext}`;
}

export function packageContentDisposition(release: AppReleaseRecord): string {
  const ascii = asciiFileName(release);
  const utf8Name = sanitizeFileName(`${release.fileName || ascii}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`;
}

export interface PackageResponseOptions {
  method: "GET" | "HEAD";
  onDownloadStart?: () => void;
}

/** 输出本地安装包：支持 Range（断点续传）与 HEAD，不缓存以便及时获取新版本 */
export async function buildPackageResponse(
  req: Request,
  release: AppReleaseRecord,
  opts: PackageResponseOptions
): Promise<Response> {
  const meta = appPlatformMeta(release.platform);
  const abs = resolveAppPackagePath(release.filePath);
  if (!abs) return new Response("Not Found", { status: 404 });

  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(abs);
    if (!stat.isFile()) return new Response("Not Found", { status: 404 });
  } catch {
    return new Response("安装包文件不存在，可能已被清理", { status: 404 });
  }

  const size = stat.size;
  const baseHeaders: Record<string, string> = {
    "Content-Type": meta.contentType,
    "Content-Disposition": packageContentDisposition(release),
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  const range = req.headers.get("range");
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m) {
      return new Response("Invalid Range", {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }
    let start: number;
    let end: number;
    if (m[1] === "" && m[2] !== "") {
      const suffix = Number(m[2]);
      if (!Number.isFinite(suffix) || suffix <= 0 || size <= 0) {
        return new Response("Range Not Satisfiable", {
          status: 416,
          headers: { "Content-Range": `bytes */${size}` },
        });
      }
      start = Math.max(0, size - suffix);
      end = size - 1;
    } else {
      start = m[1] ? Number(m[1]) : 0;
      end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size || size <= 0) {
      return new Response("Range Not Satisfiable", {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }
    // 仅在从文件头开始的 GET 请求上计数，避免 Range 分片重复累加
    if (opts.method === "GET" && start === 0) opts.onDownloadStart?.();
    const headers = {
      ...baseHeaders,
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${size}`,
    };
    if (opts.method === "HEAD") return new Response(null, { status: 206, headers });
    const stream = Readable.toWeb(fs.createReadStream(abs, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers });
  }

  if (opts.method === "GET") opts.onDownloadStart?.();
  const headers = { ...baseHeaders, "Content-Length": String(size) };
  if (opts.method === "HEAD") return new Response(null, { status: 200, headers });
  const stream = Readable.toWeb(fs.createReadStream(abs)) as ReadableStream;
  return new Response(stream, { status: 200, headers });
}

/** 中文版 HTTP 状态错误 JSON（与统一响应格式一致） */
export function jsonError(error: string, status = 400): Response {
  return new Response(JSON.stringify({ ok: false, error }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
