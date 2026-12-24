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
import {
  COLLECTIONS as SEED_COLLECTIONS,
  EPISODES as SEED_EPISODES,
  type Collection,
  type Episode,
} from "@/lib/data";

const KEY_COLLECTIONS = "baby.content.collections";
const KEY_EPISODES = "baby.content.episodes";

interface ContentContextValue {
  collections: Collection[];
  episodes: Episode[];
  createCollection: (input: Omit<Collection, "id">) => Collection;
  updateCollection: (id: string, patch: Partial<Collection>) => void;
  deleteCollection: (id: string) => void;
  createEpisode: (input: Omit<Episode, "id">) => Episode;
  updateEpisode: (id: string, patch: Partial<Episode>) => void;
  deleteEpisode: (id: string) => void;
  episodesOf: (collectionId: string) => Episode[];
  boundCountOf: (collectionId: string) => number;
  totalDurationOf: (collectionId: string) => number;
  resetDemo: () => void;
}

const ContentContext = createContext<ContentContextValue | null>(null);

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function ContentProvider({ children }: { children: ReactNode }) {
  const [collections, setCollections] = useState<Collection[]>(SEED_COLLECTIONS);
  const [episodes, setEpisodes] = useState<Episode[]>(SEED_EPISODES);

  useEffect(() => {
    try {
      const c = localStorage.getItem(KEY_COLLECTIONS);
      const e = localStorage.getItem(KEY_EPISODES);
      if (c) setCollections(JSON.parse(c));
      if (e) setEpisodes(JSON.parse(e));
    } catch {
      /* 存储损坏时回退到内置演示数据 */
    }
  }, []);

  const persistCollections = useCallback((next: Collection[]) => {
    setCollections(next);
    try {
      localStorage.setItem(KEY_COLLECTIONS, JSON.stringify(next));
    } catch {
      /* 超出配额时忽略，界面仍可操作 */
    }
  }, []);

  const persistEpisodes = useCallback((next: Episode[]) => {
    setEpisodes(next);
    try {
      localStorage.setItem(KEY_EPISODES, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const createCollection = useCallback(
    (input: Omit<Collection, "id">): Collection => {
      const item: Collection = { ...input, id: uid("col") };
      persistCollections([...collections, item]);
      return item;
    },
    [collections, persistCollections]
  );

  const updateCollection = useCallback(
    (id: string, patch: Partial<Collection>) => {
      persistCollections(
        collections.map((c) => (c.id === id ? { ...c, ...patch } : c))
      );
    },
    [collections, persistCollections]
  );

  const deleteCollection = useCallback(
    (id: string) => {
      persistCollections(collections.filter((c) => c.id !== id));
      persistEpisodes(episodes.filter((e) => e.collectionId !== id));
    },
    [collections, episodes, persistCollections, persistEpisodes]
  );

  const createEpisode = useCallback(
    (input: Omit<Episode, "id">): Episode => {
      const item: Episode = { ...input, id: uid("ep") };
      persistEpisodes([...episodes, item]);
      return item;
    },
    [episodes, persistEpisodes]
  );

  const updateEpisode = useCallback(
    (id: string, patch: Partial<Episode>) => {
      persistEpisodes(
        episodes.map((e) => (e.id === id ? { ...e, ...patch } : e))
      );
    },
    [episodes, persistEpisodes]
  );

  const deleteEpisode = useCallback(
    (id: string) => {
      persistEpisodes(episodes.filter((e) => e.id !== id));
    },
    [episodes, persistEpisodes]
  );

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

  const resetDemo = useCallback(() => {
    persistCollections(SEED_COLLECTIONS);
    persistEpisodes(SEED_EPISODES);
  }, [persistCollections, persistEpisodes]);

  const value = useMemo<ContentContextValue>(
    () => ({
      collections,
      episodes,
      createCollection,
      updateCollection,
      deleteCollection,
      createEpisode,
      updateEpisode,
      deleteEpisode,
      episodesOf,
      boundCountOf,
      totalDurationOf,
      resetDemo,
    }),
    [
      collections,
      episodes,
      createCollection,
      updateCollection,
      deleteCollection,
      createEpisode,
      updateEpisode,
      deleteEpisode,
      episodesOf,
      boundCountOf,
      totalDurationOf,
      resetDemo,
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

// 读取本地图片并压缩为 16:9 JPEG dataURL（避免 localStorage 超限）
export function readCoverImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("图片解析失败"));
      img.onload = () => {
        const w = 640;
        const h = 360;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas 不可用"));
        // 居中裁切为 16:9
        const scale = Math.max(w / img.width, h / img.height);
        const sw = w / scale;
        const sh = h / scale;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
