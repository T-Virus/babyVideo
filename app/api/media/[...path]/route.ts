import fs from "node:fs";
import { Readable } from "node:stream";
import { mimeOf, resolveMediaPath } from "@/lib/server/upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

function notFound() {
  return new Response("Not Found", { status: 404 });
}

export async function GET(req: Request, { params }: Ctx) {
  const { path: segments } = await params;
  const file = resolveMediaPath(segments);
  if (!file) return notFound();

  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(file);
    if (!stat.isFile()) return notFound();
  } catch {
    return notFound();
  }

  const size = stat.size;
  const type = mimeOf(file);
  const baseHeaders = {
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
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
      // 后缀范围 bytes=-N：返回文件最后 N 字节（ExoPlayer 探测 MP4 尾部 moov 常用）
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
    const stream = Readable.toWeb(
      fs.createReadStream(file, { start, end })
    ) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Type": type,
        "Content-Length": String(end - start + 1),
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  const stream = Readable.toWeb(fs.createReadStream(file)) as ReadableStream;
  return new Response(stream, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Type": type,
      "Content-Length": String(size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
