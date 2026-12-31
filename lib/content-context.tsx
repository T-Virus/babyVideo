"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Collection, Episode } from "@/lib/data";
import { apiJson, apiRequest } from "@/lib/client-api";
import { mergeRemoteProgress, type WatchProgressEntry } from "@/lib/watch-progress";

export interface RecentEntry extends WatchProgressEntry {
  episodeId: string;
  episode: Episode | null;
  collection: Collection | null;
}

interface ContentContextValue {
  collections: Collection[];
  episodes: Episode[];
  loading: boolean;
  error: string;
  favorites: string[];
  recent: RecentEntry[];
  toggleFavorite: (collectionId: string) => Promise<void>;
  refreshLibrary: () => Promise<void>;
  refresh: () => Promise<void>;
  createCollection: (input: Omit<Collection, "id">) => Promise<Collection>;
  updateCollection: (id: string, patch: Partial<Collection>) => Promise<void>;
  deleteCollection: (id: string) => Promise<void>;
  createEpisode: (input: Omit<Episode, "id">) => Promise<Episode>;
  updateEpisode: (id: string, patch: Partial<Episode>) => Promise<void>;
  deleteEpisode: (id: string) => Promise<void>;
  episodesOf: (collectionId: string) => Episode[];
  boundCountOf: (collectionId: string) => number;
  totalDurationOf: (collectionId: string) => number;
  uploadFile: (
    file: File,
    kind: "cover" | "video"
  ) => Promise<UploadResult>;
}

export interface UploadResult {
  url: string;
  name?: string;
  size?: number;
  kind?: "cover" | "video";
  durationSec: number | null;
}

const ContentContext = createContext<ContentContextValue | null>(null);

export function ContentProvider({ children }: { children: ReactNode }) {
  // 内容完全来自服务端 SQLite，不内置任何演示数据
  const [collections, setCollections] = useState<Collection[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recent, setRecent] = useState<RecentEntry[]>([]);

  const refreshLibrary = useCallback(async () => {
    try {
      const data = await apiRequest<{
        favorites: string[];
        recent: RecentEntry[];
        progress: Record<string, WatchProgressEntry>;
      }>("/api/me/library");
      setFavorites(data.favorites || []);
      setRecent(data.recent || []);
      mergeRemoteProgress(data.progress);
    } catch {
      /* 网络异常时沿用本机收藏 / 观看记录 */
    }
  }, []);

  const toggleFavorite = useCallback(async (collectionId: string) => {
    const favorited = !favorites.includes(collectionId);
    // 乐观更新，失败后以服务端为准
    setFavorites((prev) =>
      favorited ? [...prev.filter((x) => x !== collectionId), collectionId] : prev.filter((x) => x !== collectionId)
    );
    try {
      const res = await apiRequest<{ favorites: string[] }>(
        "/api/me/favorites",
        apiJson("POST", { collectionId, favorited })
      );
      setFavorites(res.favorites || []);
    } catch {
      await refreshLibrary();
    }
  }, [favorites, refreshLibrary]);

  const refresh = useCallback(async () => {
    try {
      const [cols, eps] = await Promise.all([
        apiRequest<Collection[]>("/api/collections"),
        apiRequest<Episode[]>("/api/episodes"),
      ]);
      setCollections(cols);
      setEpisodes(eps);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载内容失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    void refreshLibrary();
  }, [refresh, refreshLibrary]);

  const createCollection = useCallback(
    async (input: Omit<Collection, "id">): Promise<Collection> => {
      const item = await apiRequest<Collection>("/api/collections", apiJson("POST", input));
      setCollections((prev) => [...prev, item]);
      return item;
    },
    []
  );

  const updateCollection = useCallback(
    async (id: string, patch: Partial<Collection>): Promise<void> => {
      const next = await apiRequest<Collection>(
        `/api/collections/${encodeURIComponent(id)}`,
        apiJson("PATCH", patch)
      );
      setCollections((prev) => prev.map((c) => (c.id === id ? next : c)));
    },
    []
  );

  const deleteCollection = useCallback(async (id: string): Promise<void> => {
    await apiRequest(`/api/collections/${encodeURIComponent(id)}`, { method: "DELETE" });
    setCollections((prev) => prev.filter((c) => c.id !== id));
    setEpisodes((prev) => prev.filter((e) => e.collectionId !== id));
  }, []);

  const createEpisode = useCallback(
    async (input: Omit<Episode, "id">): Promise<Episode> => {
      const item = await apiRequest<Episode>("/api/episodes", apiJson("POST", input));
      setEpisodes((prev) => [...prev, item]);
      return item;
    },
    []
  );

  const updateEpisode = useCallback(
    async (id: string, patch: Partial<Episode>): Promise<void> => {
      const next = await apiRequest<Episode>(
        `/api/episodes/${encodeURIComponent(id)}`,
        apiJson("PATCH", patch)
      );
      setEpisodes((prev) => prev.map((e) => (e.id === id ? next : e)));
    },
    []
  );

  const deleteEpisode = useCallback(async (id: string): Promise<void> => {
    await apiRequest(`/api/episodes/${encodeURIComponent(id)}`, { method: "DELETE" });
    setEpisodes((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const episodesOf = useCallback(
    (collectionId: string) =>
      episodes
        .filter((e) => e.collectionId === collectionId)
        .sort((a, b) => a.no - b.no),
    [episodes]
  );

  const boundCountOf = useCallback(
    (collectionId: string) =>
      episodes.filter((e) => e.collectionId === collectionId && e.file && e.playable)
        .length,
    [episodes]
  );

  const totalDurationOf = useCallback(
    (collectionId: string) =>
      episodes
        .filter((e) => e.collectionId === collectionId)
        .reduce((s, e) => s + e.duration, 0),
    [episodes]
  );

  const uploadFile = useCallback(
    async (file: File, kind: "cover" | "video"): Promise<UploadResult> => {
      const form = new FormData();
      form.append("kind", kind);
      form.append("file", file);
      const res = await apiRequest<UploadResult>("/api/upload", {
        method: "POST",
        body: form,
      });
      return {
        url: res.url,
        name: res.name,
        size: res.size,
        kind: res.kind,
        durationSec:
          typeof res.durationSec === "number" && res.durationSec > 0
            ? res.durationSec
            : null,
      };
    },
    []
  );

  const value = useMemo<ContentContextValue>(
    () => ({
      collections,
      episodes,
      loading,
      error,
      favorites,
      recent,
      toggleFavorite,
      refreshLibrary,
      refresh,
      createCollection,
      updateCollection,
      deleteCollection,
      createEpisode,
      updateEpisode,
      deleteEpisode,
      episodesOf,
      boundCountOf,
      totalDurationOf,
      uploadFile,
    }),
    [
      collections,
      episodes,
      loading,
      error,
      favorites,
      recent,
      toggleFavorite,
      refreshLibrary,
      refresh,
      createCollection,
      updateCollection,
      deleteCollection,
      createEpisode,
      updateEpisode,
      deleteEpisode,
      episodesOf,
      boundCountOf,
      totalDurationOf,
      uploadFile,
    ]
  );

  return (
    <ContentContext.Provider value={value}>{children}</ContentContext.Provider>
  );
}

export function useContent(): ContentContextValue {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error("useContent 必须在 ContentProvider 内使用");
  return ctx;
}
