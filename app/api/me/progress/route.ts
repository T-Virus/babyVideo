import { RECENT_PROGRESS_LIMIT } from "@/lib/core";
import { fail, ok, readJson } from "@/lib/server/api";
import {
  getEpisode,
  getWatchProgressMap,
  mergeWatchProgress,
  type WatchProgressRow,
} from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function recentOf(progress: Record<string, WatchProgressRow>) {
  return Object.values(progress)
    .filter((p) => p.updatedAt > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, RECENT_PROGRESS_LIMIT);
}

// 三端观看进度云端同步：本机优先写入，联网后按 updatedAt 合并上传
export async function GET() {
  const progress = getWatchProgressMap();
  return ok({ progress, recent: recentOf(progress) });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const raw = Array.isArray(body.entries)
    ? body.entries
    : body.episodeId
    ? [body]
    : [];
  if (raw.length === 0) return fail("缺少观看进度条目");
  const entries: WatchProgressRow[] = [];
  for (const item of raw.slice(0, 500)) {
    if (!item || typeof item !== "object") continue;
    const e = item as Record<string, unknown>;
    const episodeId = typeof e.episodeId === "string" ? e.episodeId.trim() : "";
    const ep = episodeId ? getEpisode(episodeId) : null;
    if (!ep) continue;
    entries.push({
      episodeId,
      collectionId: ep.collectionId,
      posSec: Math.max(0, Number(e.posSec) || 0),
      durationSec: Math.max(0, Number(e.durationSec) || 0),
      completed: Boolean(e.completed),
      updatedAt: Number(e.updatedAt) || Date.now(),
    });
  }
  const progress = mergeWatchProgress(entries);
  return ok({ progress, recent: recentOf(progress), saved: entries.length });
}
