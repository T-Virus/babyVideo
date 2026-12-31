import { RECENT_PROGRESS_LIMIT } from "@/lib/core";
import { ok } from "@/lib/server/api";
import {
  getCollection,
  getEpisode,
  getWatchProgressMap,
  listCollections,
  listEpisodes,
  listFavorites,
} from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 首页「最近播放 / 收藏」聚合接口：三端共用同一份数据，避免各端自行拼装
export async function GET() {
  const collections = listCollections();
  const episodes = listEpisodes();
  const progress = getWatchProgressMap();
  const recent = Object.values(progress)
    .filter((p) => p.updatedAt > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, RECENT_PROGRESS_LIMIT)
    .map((p) => ({
      ...p,
      episode: getEpisode(p.episodeId) ?? null,
      collection: getCollection(p.collectionId) ?? null,
    }))
    .filter((item) => item.episode && item.collection);
  // favorites 与 bootstrap / /api/me/favorites 保持同一契约：合集 id 数组
  const favoriteIds = listFavorites();
  const favoriteCollections = favoriteIds
    .map((id) => collections.find((c) => c.id === id))
    .filter((c): c is (typeof collections)[number] => Boolean(c))
    .map((c) => ({
      ...c,
      episodeCount: episodes.filter((e) => e.collectionId === c.id).length,
    }));
  return ok({ recent, favorites: favoriteIds, favoriteCollections, progress });
}
