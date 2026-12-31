// 三端统一的本地观看记录契约（Web / Android / HarmonyOS 使用同一套键名与语义）
// 仅保存在本机，不参与家庭共享时长的服务端记账；用于「上次看到哪里」和断点续播。
//   localStorage["baby.watch.progress"] = { [episodeId]: WatchProgressEntry }
//   localStorage["baby.auto.next"] = "1" | "0"（默认 "1"）
//   localStorage["baby.active.cat"] = 首页选中的分类 id（默认 "habit"）
//   localStorage["baby.active.range"] = { [collectionId]: 选集分段索引 }（0 = 全部，未记录 = 跟随上次播放）
// 仅保留最近 8 条观看记录：写入新数据时按 updatedAt 移除最旧，与云端 watch_progress 上限一致

export interface WatchProgressEntry {
  collectionId: string;
  posSec: number;
  durationSec: number;
  updatedAt: number;
  completed?: boolean;
}

export type ResumeReason = "continue" | "next" | "start" | "rewatch";

export interface ResumeTarget {
  episodeId: string;
  posSec: number;
  reason: ResumeReason;
  updatedAt: number;
}

export interface ProgressEpisode {
  id: string;
  collectionId: string;
  no: number;
  duration: number;
  file: string;
  playable: boolean;
}

export interface LastPlayed {
  episodeId: string;
  no: number;
  posSec: number;
  durationSec: number;
  updatedAt: number;
}

const PROGRESS_KEY = "baby.watch.progress";
const AUTO_NEXT_KEY = "baby.auto.next";
const ACTIVE_CAT_KEY = "baby.active.cat";
const ACTIVE_RANGE_KEY = "baby.active.range";
const PLAYER_QUALITY_KEY = "baby.player.quality";
const PLAYER_SPEED_KEY = "baby.player.speed";
// 与 lib/core.ts、Android Core.kt、Harmony Core.ets 的 RECENT_PROGRESS_LIMIT 保持一致
const RECENT_PROGRESS_LIMIT = 8;
const MAX_ACTIVE_RANGES = 100;

/** 少于 3 秒不视为有效续播点，避免刚打开就跳走 */
export const RESUME_MIN_SEC = 3;
/** 距片尾不足 5 秒视为已看完 */
export const COMPLETE_TAIL_SEC = 5;

// 原始 JSON 字符串 → 解析结果缓存（localStorage 变化时自动失效）
let cachedRaw: string | null | undefined = undefined;
let cachedMap: Record<string, WatchProgressEntry> | null = null;

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readMap(): Record<string, WatchProgressEntry> {
  const s = storage();
  if (!s) return {};
  let raw: string | null;
  try {
    raw = s.getItem(PROGRESS_KEY);
  } catch {
    return {};
  }
  // 同一次渲染中会连续读取多集进度，按原始字符串缓存解析结果避免重复 JSON.parse
  if (raw === cachedRaw && cachedMap) return cachedMap;
  let out: Record<string, WatchProgressEntry> = {};
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [id, item] of Object.entries(parsed as Record<string, unknown>)) {
        if (!item || typeof item !== "object") continue;
        const e = item as Record<string, unknown>;
        if (typeof e.collectionId !== "string") continue;
        out[id] = {
          collectionId: e.collectionId,
          posSec: Number(e.posSec) || 0,
          durationSec: Number(e.durationSec) || 0,
          updatedAt: Number(e.updatedAt) || 0,
          completed: Boolean(e.completed),
        };
      }
    }
  } catch {
    out = {};
  }
  cachedRaw = raw;
  cachedMap = out;
  return out;
}

// 保证同一毫秒内连续保存也有确定的先后顺序（例如自动连播瞬间标记已看完并推荐下一集）
let lastUpdatedAt = 0;

function nextUpdatedAt(): number {
  lastUpdatedAt = Math.max(Date.now(), lastUpdatedAt + 1);
  return lastUpdatedAt;
}

function writeMap(map: Record<string, WatchProgressEntry>): void {
  const s = storage();
  if (!s) return;
  const keys = Object.keys(map);
  if (keys.length > RECENT_PROGRESS_LIMIT) {
    keys
      .sort((a, b) => (map[a].updatedAt || 0) - (map[b].updatedAt || 0))
      .slice(0, keys.length - RECENT_PROGRESS_LIMIT)
      .forEach((k) => delete map[k]);
  }
  try {
    const json = JSON.stringify(map);
    s.setItem(PROGRESS_KEY, json);
    cachedRaw = json;
    cachedMap = map;
  } catch {
    /* 隐私模式或空间不足时静默降级，不影响播放；同时丢弃内存中的未落盘改动 */
    cachedRaw = undefined;
    cachedMap = null;
  }
}

export function getWatchProgress(episodeId: string): WatchProgressEntry | null {
  return readMap()[episodeId] ?? null;
}

export function saveWatchProgress(
  episodeId: string,
  collectionId: string,
  posSec: number,
  durationSec: number,
  completed = false
): void {
  if (!episodeId) return;
  const map = readMap();
  const pos = Math.max(0, Math.round(posSec));
  // 已看完的分集再次打开，不足续播阈值就退出时不覆盖「已看完」标记
  const prev = map[episodeId];
  if (!completed && pos < RESUME_MIN_SEC && prev && isProgressCompleted(prev)) return;
  map[episodeId] = {
    collectionId,
    posSec: pos,
    durationSec: Math.max(0, Math.round(durationSec)),
    updatedAt: nextUpdatedAt(),
    completed,
  };
  writeMap(map);
  syncWatchProgress();
}

export function clearWatchProgress(episodeId: string): void {
  const map = readMap();
  if (!(episodeId in map)) return;
  delete map[episodeId];
  writeMap(map);
  syncWatchProgress(true);
}

export function isProgressCompleted(entry: WatchProgressEntry | null): boolean {
  if (!entry) return false;
  if (entry.completed) return true;
  return entry.durationSec > 0 && entry.posSec >= entry.durationSec - COMPLETE_TAIL_SEC;
}

export function getAutoNext(): boolean {
  const s = storage();
  if (!s) return true;
  try {
    return s.getItem(AUTO_NEXT_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setAutoNext(enabled: boolean): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(AUTO_NEXT_KEY, enabled ? "1" : "0");
  } catch {
    /* ignore */
  }
}

/** 首页选中的分类 id；未保存时返回空串，由调用方回退默认分类 */
export function getActiveCat(): string {
  const s = storage();
  if (!s) return "";
  try {
    return s.getItem(ACTIVE_CAT_KEY) || "";
  } catch {
    return "";
  }
}

export function setActiveCat(catId: string): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(ACTIVE_CAT_KEY, catId);
  } catch {
    /* ignore */
  }
}

function readActiveRanges(): Record<string, number> {
  const s = storage();
  if (!s) return {};
  let raw: string | null;
  try {
    raw = s.getItem(ACTIVE_RANGE_KEY);
  } catch {
    return {};
  }
  const out: Record<string, number> = {};
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
        const n = Number(value);
        if (Number.isInteger(n) && n >= 0) out[id] = n;
      }
    }
  } catch {
    /* ignore */
  }
  return out;
}

/** 某合集手动选中的选集分段索引；null 表示从未手动选过（由调用方按上次播放定位），0 表示「全部」 */
export function getActiveRange(collectionId: string): number | null {
  if (!collectionId) return null;
  const map = readActiveRanges();
  return Object.prototype.hasOwnProperty.call(map, collectionId) ? map[collectionId] : null;
}

export function setActiveRange(collectionId: string, index: number): void {
  const s = storage();
  if (!s || !collectionId) return;
  const map = readActiveRanges();
  map[collectionId] = Math.max(0, Math.floor(index));
  const keys = Object.keys(map);
  if (keys.length > MAX_ACTIVE_RANGES) {
    keys.slice(0, keys.length - MAX_ACTIVE_RANGES).forEach((k) => delete map[k]);
  }
  try {
    s.setItem(ACTIVE_RANGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

/** 播放页清晰度偏好："auto" 或 "720p" 等清单里的 quality.id */
export function getPlayerQuality(): string {
  const s = storage();
  if (!s) return "auto";
  try {
    return s.getItem(PLAYER_QUALITY_KEY) || "auto";
  } catch {
    return "auto";
  }
}

export function setPlayerQuality(qualityId: string): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(PLAYER_QUALITY_KEY, qualityId || "auto");
  } catch {
    /* ignore */
  }
}

/** 播放页倍速偏好（0.75 / 1 / 1.25 / 1.5 / 2） */
export function getPlayerSpeed(): number {
  const s = storage();
  if (!s) return 1;
  try {
    const n = Number(s.getItem(PLAYER_SPEED_KEY));
    return [0.75, 1, 1.25, 1.5, 2].includes(n) ? n : 1;
  } catch {
    return 1;
  }
}

export function setPlayerSpeed(speed: number): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(PLAYER_SPEED_KEY, String(speed));
  } catch {
    /* ignore */
  }
}

/** 启动/重连时把云端较新的观看进度合并回本机（updatedAt 大者胜） */
export function mergeRemoteProgress(
  remote: Record<string, WatchProgressEntry> | null | undefined
): void {
  if (!remote || typeof remote !== "object") return;
  const local = readMap();
  let changed = false;
  for (const [id, entry] of Object.entries(remote)) {
    if (!entry || !entry.collectionId) continue;
    const prev = local[id];
    if (!prev || Number(entry.updatedAt) > Number(prev.updatedAt || 0)) {
      local[id] = {
        collectionId: entry.collectionId,
        posSec: Number(entry.posSec) || 0,
        durationSec: Number(entry.durationSec) || 0,
        updatedAt: Number(entry.updatedAt) || 0,
        completed: Boolean(entry.completed),
      };
      changed = true;
    }
  }
  // 即使云端没有新增，也顺手清理历史遗留的超限本机记录
  if (changed || Object.keys(local).length > RECENT_PROGRESS_LIMIT) writeMap(local);
}

let lastProgressSyncAt = 0;

/** 本机进度节流上传，保证多端「上次看到哪里」一致；失败静默不影响播放 */
export function syncWatchProgress(force = false): void {
  if (typeof fetch !== "function") return;
  const now = Date.now();
  if (!force && now - lastProgressSyncAt < 3000) return;
  lastProgressSyncAt = now;
  const map = readMap();
  const entries = Object.entries(map)
    .map(([episodeId, e]) => ({ episodeId, ...e }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, RECENT_PROGRESS_LIMIT);
  if (entries.length === 0) return;
  try {
    void fetch("/api/me/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entries }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

export function isPlayableEpisode(e: ProgressEpisode): boolean {
  return Boolean(e.file && e.playable);
}

/** 按集数升序返回可播放分集 */
export function playableEpisodes<T extends ProgressEpisode>(eps: T[]): T[] {
  return eps.filter(isPlayableEpisode).sort((a, b) => a.no - b.no);
}

/** 当前集之后的下一集可播放分集 */
export function nextPlayableEpisode<T extends ProgressEpisode>(
  eps: T[],
  currentId: string
): T | null {
  const ordered = playableEpisodes(eps);
  const idx = ordered.findIndex((e) => e.id === currentId);
  if (idx < 0) return null;
  return ordered[idx + 1] ?? null;
}

/**
 * 计算某合集的「继续观看」目标：
 * 1. 最近更新的未完成分集（进度 >= 3 秒）→ 从上次位置续播；
 * 2. 最近更新的已看完分集 → 推荐下一集（若有），否则重看该集；
 * 3. 无记录 → 第一集从头开始。
 */
/** 合集最近一次播放的分集与进度（用于信息卡上「上次播放」回显） */
export function lastPlayedEpisode<T extends ProgressEpisode>(
  collectionId: string,
  episodes: readonly T[]
): LastPlayed | null {
  const ordered = playableEpisodes(
    episodes.filter((e) => e.collectionId === collectionId)
  );
  const map = readMap();
  let best: LastPlayed | null = null;
  for (const ep of ordered) {
    const entry = map[ep.id];
    if (entry && (!best || entry.updatedAt > best.updatedAt)) {
      best = {
        episodeId: ep.id,
        no: ep.no,
        posSec: entry.posSec,
        durationSec: entry.durationSec,
        updatedAt: entry.updatedAt,
      };
    }
  }
  return best;
}

export function collectionResume(
  collectionId: string,
  episodes: ProgressEpisode[]
): ResumeTarget | null {
  const ordered = playableEpisodes(
    episodes.filter((e) => e.collectionId === collectionId)
  );
  if (ordered.length === 0) return null;
  const map = readMap();
  const entries = ordered
    .map((ep) => ({ ep, entry: map[ep.id] ?? null }))
    .filter((x): x is { ep: ProgressEpisode; entry: WatchProgressEntry } => x.entry !== null)
    .sort((a, b) => b.entry.updatedAt - a.entry.updatedAt);

  const inProgress = entries.find(
    (x) => !isProgressCompleted(x.entry) && x.entry.posSec >= RESUME_MIN_SEC
  );
  if (inProgress) {
    return {
      episodeId: inProgress.ep.id,
      posSec: inProgress.entry.posSec,
      reason: "continue",
      updatedAt: inProgress.entry.updatedAt,
    };
  }

  const latest = entries[0];
  if (latest) {
    if (isProgressCompleted(latest.entry)) {
      const idx = ordered.findIndex((e) => e.id === latest.ep.id);
      const next = ordered[idx + 1];
      if (next) {
        return {
          episodeId: next.id,
          posSec: 0,
          reason: "next",
          updatedAt: latest.entry.updatedAt,
        };
      }
      return {
        episodeId: latest.ep.id,
        posSec: 0,
        reason: "rewatch",
        updatedAt: latest.entry.updatedAt,
      };
    }
    return {
      episodeId: latest.ep.id,
      posSec: 0,
      reason: "continue",
      updatedAt: latest.entry.updatedAt,
    };
  }

  return {
    episodeId: ordered[0].id,
    posSec: 0,
    reason: "start",
    updatedAt: 0,
  };
}
