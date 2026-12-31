// ============================================================
// 本机观看进度记录（与 Web lib/watch-progress.ts、Android WatchProgress.kt 同契约）
// 仅保存在本机 preferences，不影响家庭共享时长的服务端记账
// 用于「继续观看 / 上次看到哪里」、断点续播与播完自动下一集
// 仅保留最近 8 条（RECENT_PROGRESS_LIMIT），写入新数据时按 updatedAt 移除最旧
// ============================================================

import { RECENT_PROGRESS_LIMIT } from './Core';
import { CollectionItem, EpisodeItem, ProgressSyncItem, WatchProgressEntry } from './Models';
import {
  getAutoNext,
  getWatchProgressRaw,
  setAutoNext,
  setWatchProgressRaw
} from './Prefs';

export { WatchProgressEntry };

export interface RecentProgressItem {
  episodeId: string;
  entry: WatchProgressEntry;
  episode: EpisodeItem;
}

export function mergeRemoteProgress(remote: Record<string, WatchProgressEntry> | undefined): void {
  if (remote === undefined) {
    return;
  }
  const map: Map<string, WatchProgressEntry> = new Map<string, WatchProgressEntry>(readMap());
  const keys: string[] = Object.keys(remote);
  let changed: boolean = false;
  for (let i = 0; i < keys.length; i++) {
    const id: string = keys[i];
    const e: WatchProgressEntry = remote[id];
    if (e === undefined || e === null || e.collectionId.length === 0) {
      continue;
    }
    const prev: WatchProgressEntry | undefined = map.get(id);
    if (prev === undefined || e.updatedAt > prev.updatedAt) {
      map.set(id, e);
      changed = true;
    }
  }
  // 即使云端没有新增，也顺手清理历史遗留的超限本机记录
  if (changed || map.size > RECENT_PROGRESS_LIMIT) {
    writeMap(map);
  }
}

export function entriesForSync(): ProgressSyncItem[] {
  const map: Map<string, WatchProgressEntry> = readMap();
  const keys: string[] = Array.from(map.keys());
  const items: ProgressSyncItem[] = [];
  for (let i = 0; i < keys.length; i++) {
    const e: WatchProgressEntry | undefined = map.get(keys[i]);
    if (e !== undefined) {
      const item: ProgressSyncItem = {
        episodeId: keys[i],
        collectionId: e.collectionId,
        posSec: e.posSec,
        durationSec: e.durationSec,
        updatedAt: e.updatedAt
      };
      if (e.completed !== undefined) {
        item.completed = e.completed;
      }
      items.push(item);
    }
  }
  items.sort((a: ProgressSyncItem, b: ProgressSyncItem) => b.updatedAt - a.updatedAt);
  return items.slice(0, RECENT_PROGRESS_LIMIT);
}

export function progressRevision(): number {
  const map: Map<string, WatchProgressEntry> = readMap();
  let max: number = 0;
  map.forEach((e: WatchProgressEntry) => {
    if (e.updatedAt > max) {
      max = e.updatedAt;
    }
  });
  return max;
}

export function recentProgress(
  eps: EpisodeItem[],
  cols: CollectionItem[],
  limit: number = RECENT_PROGRESS_LIMIT
): RecentProgressItem[] {
  const epById: Map<string, EpisodeItem> = new Map<string, EpisodeItem>();
  for (let i = 0; i < eps.length; i++) {
    epById.set(eps[i].id, eps[i]);
  }
  const colIds: Set<string> = new Set<string>();
  for (let i = 0; i < cols.length; i++) {
    colIds.add(cols[i].id);
  }
  const map: Map<string, WatchProgressEntry> = readMap();
  const out: RecentProgressItem[] = [];
  map.forEach((e: WatchProgressEntry, id: string) => {
    const ep: EpisodeItem | undefined = epById.get(id);
    if (e.updatedAt > 0 && colIds.has(e.collectionId) && ep !== undefined &&
      ep.playable && ep.file.length > 0) {
      out.push({ episodeId: id, entry: e, episode: ep });
    }
  });
  out.sort((a: RecentProgressItem, b: RecentProgressItem) => b.entry.updatedAt - a.entry.updatedAt);
  return out.slice(0, limit);
}

export function prevPlayableEpisode(eps: EpisodeItem[], currentId: string): EpisodeItem | null {
  const ordered: EpisodeItem[] = playableEpisodes(eps);
  for (let i = 0; i < ordered.length; i++) {
    if (ordered[i].id === currentId) {
      return i > 0 ? ordered[i - 1] : null;
    }
  }
  return null;
}

export interface ResumeTarget {
  episodeId: string;
  posSec: number;
  reason: string; // continue | next | start | rewatch
}

export interface LastPlayed {
  episodeId: string;
  no: number;
  posSec: number;
  durationSec: number;
  updatedAt: number;
}

const RESUME_MIN_SEC: number = 3;
const COMPLETE_TAIL_SEC: number = 5;

// 同一毫秒内连续保存也保证严格递增，便于稳定判断「最近观看」
let lastUpdatedAt: number = 0;

// 原始 JSON 字符串 → 解析结果缓存（preferences 内容变化时自动失效）
let cachedRaw: string = '';
let cachedMap: Map<string, WatchProgressEntry> | null = null;
let progressSyncHook: (() => void) | null = null;

/** 注册云端进度同步回调（由 Index 在启动时注入，本机优先写入后触发） */
export function registerProgressSync(hook: (() => void) | null): void {
  progressSyncHook = hook;
}

function nextUpdatedAt(): number {
  lastUpdatedAt = Math.max(Date.now(), lastUpdatedAt + 1);
  return lastUpdatedAt;
}

export { getAutoNext, setAutoNext, RESUME_MIN_SEC };

export function getWatchProgress(episodeId: string): WatchProgressEntry | null {
  const hit: WatchProgressEntry | undefined = readMap().get(episodeId);
  return hit !== undefined ? hit : null;
}

export function saveWatchProgress(
  episodeId: string,
  collectionId: string,
  posSec: number,
  durationSec: number,
  completed: boolean = false
): void {
  if (episodeId.length === 0) {
    return;
  }
  const map: Map<string, WatchProgressEntry> = new Map<string, WatchProgressEntry>(readMap());
  const pos: number = Math.max(0, Math.round(posSec));
  const prev: WatchProgressEntry | undefined = map.get(episodeId);
  // 已看完的分集再次打开，不足续播阈值就退出时不覆盖「已看完」标记
  if (!completed && pos < RESUME_MIN_SEC && prev !== undefined && isProgressCompleted(prev)) {
    return;
  }
  map.set(episodeId, {
    collectionId: collectionId,
    posSec: pos,
    durationSec: Math.max(0, Math.round(durationSec)),
    updatedAt: nextUpdatedAt(),
    completed: completed
  });
  writeMap(map);
}

export function clearWatchProgress(episodeId: string): void {
  const current: Map<string, WatchProgressEntry> = readMap();
  if (!current.has(episodeId)) {
    return;
  }
  const map: Map<string, WatchProgressEntry> = new Map<string, WatchProgressEntry>(current);
  map.delete(episodeId);
  writeMap(map);
}

export function isProgressCompleted(entry: WatchProgressEntry | null): boolean {
  if (entry === null) {
    return false;
  }
  return entry.completed === true ||
    (entry.durationSec > 0 && entry.posSec >= entry.durationSec - COMPLETE_TAIL_SEC);
}

export function playableEpisodes(eps: EpisodeItem[]): EpisodeItem[] {
  const out: EpisodeItem[] = [];
  for (let i = 0; i < eps.length; i++) {
    if (eps[i].playable && eps[i].file.length > 0) {
      out.push(eps[i]);
    }
  }
  out.sort((a: EpisodeItem, b: EpisodeItem) => a.no - b.no);
  return out;
}

export function nextPlayableEpisode(eps: EpisodeItem[], currentId: string): EpisodeItem | null {
  const ordered: EpisodeItem[] = playableEpisodes(eps);
  for (let i = 0; i < ordered.length; i++) {
    if (ordered[i].id === currentId) {
      return i + 1 < ordered.length ? ordered[i + 1] : null;
    }
  }
  return null;
}

/** 合集最近一次播放的分集与进度（用于信息卡上「上次播放」回显） */
export function lastPlayedEpisode(collectionId: string, eps: EpisodeItem[]): LastPlayed | null {
  const inCollection: EpisodeItem[] = [];
  for (let i = 0; i < eps.length; i++) {
    if (eps[i].collectionId === collectionId) {
      inCollection.push(eps[i]);
    }
  }
  const ordered: EpisodeItem[] = playableEpisodes(inCollection);
  const map: Map<string, WatchProgressEntry> = readMap();
  let best: LastPlayed | null = null;
  for (let i = 0; i < ordered.length; i++) {
    const entry: WatchProgressEntry | undefined = map.get(ordered[i].id);
    if (entry !== undefined && (best === null || entry.updatedAt > best.updatedAt)) {
      best = {
        episodeId: ordered[i].id,
        no: ordered[i].no,
        posSec: entry.posSec,
        durationSec: entry.durationSec,
        updatedAt: entry.updatedAt
      };
    }
  }
  return best;
}

/** 合集「继续观看」目标：未完成续播 → 已看完推下一集 → 从头开始 */
export function collectionResume(collectionId: string, eps: EpisodeItem[]): ResumeTarget | null {
  const inCollection: EpisodeItem[] = [];
  for (let i = 0; i < eps.length; i++) {
    if (eps[i].collectionId === collectionId) {
      inCollection.push(eps[i]);
    }
  }
  const ordered: EpisodeItem[] = playableEpisodes(inCollection);
  if (ordered.length === 0) {
    return null;
  }
  const map: Map<string, WatchProgressEntry> = readMap();
  const items: EpisodeItem[] = [];
  const entries: WatchProgressEntry[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const e: WatchProgressEntry | undefined = map.get(ordered[i].id);
    if (e !== undefined) {
      items.push(ordered[i]);
      entries.push(e);
    }
  }
  // 按 updatedAt 倒序
  const idx: number[] = [];
  for (let i = 0; i < entries.length; i++) {
    idx.push(i);
  }
  idx.sort((a: number, b: number) => entries[b].updatedAt - entries[a].updatedAt);

  for (let k = 0; k < idx.length; k++) {
    const i: number = idx[k];
    if (!isProgressCompleted(entries[i]) && entries[i].posSec >= RESUME_MIN_SEC) {
      return { episodeId: items[i].id, posSec: entries[i].posSec, reason: 'continue' };
    }
  }
  if (idx.length > 0) {
    const first: number = idx[0];
    if (isProgressCompleted(entries[first])) {
      for (let j = 0; j < ordered.length; j++) {
        if (ordered[j].id === items[first].id) {
          if (j + 1 < ordered.length) {
            return { episodeId: ordered[j + 1].id, posSec: 0, reason: 'next' };
          }
          break;
        }
      }
      return { episodeId: items[first].id, posSec: 0, reason: 'rewatch' };
    }
    return { episodeId: items[first].id, posSec: 0, reason: 'continue' };
  }
  return { episodeId: ordered[0].id, posSec: 0, reason: 'start' };
}

function readMap(): Map<string, WatchProgressEntry> {
  const raw: string = getWatchProgressRaw();
  if (cachedMap !== null && raw === cachedRaw) {
    return cachedMap;
  }
  const out: Map<string, WatchProgressEntry> = new Map<string, WatchProgressEntry>();
  if (raw.length === 0) {
    cachedRaw = raw;
    cachedMap = out;
    return out;
  }
  try {
    const parsed: Record<string, WatchProgressEntry> = JSON.parse(raw) as Record<string, WatchProgressEntry>;
    if (parsed === null || typeof parsed !== 'object') {
      cachedRaw = raw;
      cachedMap = out;
      return out;
    }
    const keys: string[] = Object.keys(parsed);
    for (let i = 0; i < keys.length; i++) {
      const e: WatchProgressEntry | null | undefined = parsed[keys[i]];
      if (e === undefined || e === null || typeof e !== 'object') {
        continue;
      }
      if (typeof e.collectionId !== 'string') {
        continue;
      }
      const pos: number = Number(e.posSec);
      const dur: number = Number(e.durationSec);
      const upd: number = Number(e.updatedAt);
      out.set(keys[i], {
        collectionId: e.collectionId,
        posSec: pos > 0 ? pos : 0,
        durationSec: dur > 0 ? dur : 0,
        updatedAt: upd > 0 ? upd : 0,
        completed: e.completed === true
      });
    }
  } catch (e) {
    // 损坏的本地记录直接忽略，从空记录重新开始
    out.clear();
  }
  cachedRaw = raw;
  cachedMap = out;
  return out;
}

function writeMap(map: Map<string, WatchProgressEntry>): void {
  if (map.size > RECENT_PROGRESS_LIMIT) {
    const keys: string[] = Array.from(map.keys());
    keys.sort((a: string, b: string) => {
      const ea: WatchProgressEntry | undefined = map.get(a);
      const eb: WatchProgressEntry | undefined = map.get(b);
      return (ea !== undefined ? ea.updatedAt : 0) - (eb !== undefined ? eb.updatedAt : 0);
    });
    for (let i = 0; i < keys.length - RECENT_PROGRESS_LIMIT; i++) {
      map.delete(keys[i]);
    }
  }
  const obj: Record<string, WatchProgressEntry> = {};
  const keys: string[] = Array.from(map.keys());
  for (let i = 0; i < keys.length; i++) {
    const e: WatchProgressEntry | undefined = map.get(keys[i]);
    if (e !== undefined) {
      obj[keys[i]] = e;
    }
  }
  try {
    const raw: string = JSON.stringify(obj);
    setWatchProgressRaw(raw);
    cachedRaw = raw;
    cachedMap = new Map<string, WatchProgressEntry>(map);
    if (progressSyncHook !== null) {
      progressSyncHook();
    }
  } catch (e) {
    // 存储失败不影响播放，并丢弃内存缓存避免与落盘不一致
    cachedRaw = '';
    cachedMap = null;
  }
}
