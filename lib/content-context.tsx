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
import { apiJson, apiRequest } from "@/lib/client-api";

interface ContentContextValue {
  collections: Collection[];
  episodes: Episode[];
  loading: boolean;
  error: string;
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
  resetDemo: () => Promise<void>;
  uploadFile: (file: File, kind: "cover" | "video") => Promise<string>;
}

const ContentContext = createContext<ContentContextValue | null>(null);

export function ContentProvider({ children }: { children: ReactNode }) {
  // 首屏保留内置种子数据供 SSR 渲染，挂载后以服务端 SQLite 为准
  const [collections, setCollections] = useState<Collection[]>(SEED_COLLECTIONS);
  const [episodes, setEpisodes] = useState<Episode[]>(SEED_EPISODES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
  }, [refresh]);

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

  const resetDemo = useCallback(async () => {
    const data = await apiRequest<{ collections: Collection[]; episodes: Episode[] }>(
      "/api/reset-demo",
      { method: "POST" }
    );
    setCollections(data.collections);
    setEpisodes(data.episodes);
  }, []);

  const uploadFile = useCallback(
    async (file: File, kind: "cover" | "video"): Promise<string> => {
      const form = new FormData();
      form.append("kind", kind);
      form.append("file", file);
      const res = await apiRequest<{ url: string }>("/api/upload", {
        method: "POST",
        body: form,
      });
      return res.url;
    },
    []
  );

  const value = useMemo<ContentContextValue>(
    () => ({
      collections,
      episodes,
      loading,
      error,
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
      resetDemo,
      uploadFile,
    }),
    [
      collections,
      episodes,
      loading,
      error,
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
      resetDemo,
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

// 读取本地图片并压缩为 16:9 JPEG（用于封面上传前的本地预览与体积控制）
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
