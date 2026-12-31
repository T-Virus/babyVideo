// ============================================================
// 服务端 SQLite 数据层（Node 22 内置 node:sqlite，零原生依赖）
// 供 Next.js API 与未来的 Android / 鸿蒙双端共用同一份权威数据
// ============================================================

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ZONE_ORDER, type Collection, type Episode } from "@/lib/data";
import { ageRangeOfZones, RECENT_PROGRESS_LIMIT, type Zone } from "@/lib/core";
import type { AppPlatform, AppRelease, AppReleaseStorage } from "@/lib/app-release";

export const DEFAULT_BIRTHDAY = "2023-06-01";
export const DEFAULT_DEVICE_ID = "default";

// 最近播放仅保留最新 N 条：写入后按 updatedAt 移除最旧，避免历史记录无限堆积
const TRIM_WATCH_PROGRESS_SQL = `
  DELETE FROM watch_progress WHERE episode_id NOT IN (
    SELECT episode_id FROM watch_progress
    ORDER BY updated_at DESC, episode_id DESC
    LIMIT ?
  )
`;

export interface SettingsRow {
  birthday: string;
  birthdaySet: boolean;
  customDailySec: number | null;
  customOnceSec: number | null;
  paceOnly: boolean;
  blockExternalLinks: boolean;
  updatedAt: number;
}

export interface DailyUsageRow {
  deviceId: string;
  dayKey: string;
  usedSec: number;
  updatedAt: number;
}

export interface WatchProgressRow {
  episodeId: string;
  collectionId: string;
  posSec: number;
  durationSec: number;
  completed: boolean;
  updatedAt: number;
}

interface CollectionRow {
  id: string;
  title: string;
  desc: string;
  cat: string;
  zones: string;
  min_age: number;
  max_age: number;
  pace: string;
  orientation: string;
  cover: string;
  emoji: string;
  from_color: string;
  to_color: string;
  source: string;
  playable: number;
  sort_order: number;
  created_at: number;
  updated_at: number;
}

interface AppReleaseRow {
  id: string;
  platform: string;
  version_name: string;
  version_code: number;
  notes: string;
  storage: string;
  file_name: string;
  file_path: string;
  external_url: string;
  size: number;
  sha256: string;
  force_update: number;
  published: number;
  download_count: number;
  store_url: string;
  created_at: number;
  updated_at: number;
  published_at: number;
}

interface EpisodeRow {
  id: string;
  collection_id: string;
  no: number;
  title: string;
  duration: number;
  pace: string;
  orientation: string | null;
  file: string;
  cover: string;
  emoji: string | null;
  from_color: string | null;
  to_color: string | null;
  source: string;
  playable: number;
  sort_order: number;
  created_at: number;
  updated_at: number;
  video_url: string;
  video_kind: string;
  video_platform: string;
  video_embed: string;
  video_stream: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __babyDb: DatabaseSync | undefined;
}

export function dataDir(): string {
  return process.env.BABY_DB_PATH
    ? path.dirname(path.resolve(process.env.BABY_DB_PATH))
    : path.join(process.cwd(), "data");
}

function dbPath(): string {
  return process.env.BABY_DB_PATH || path.join(dataDir(), "baby.sqlite");
}

function openDb(): DatabaseSync {
  const file = dbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  // 启动时把 WAL 合并回主库，避免发布部署只复制 baby.sqlite 时丢失最新数据
  db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 3000;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      desc TEXT NOT NULL DEFAULT '',
      cat TEXT NOT NULL DEFAULT '[]',
      zones TEXT NOT NULL DEFAULT '[]',
      min_age INTEGER NOT NULL DEFAULT 0,
      max_age INTEGER NOT NULL DEFAULT 0,
      pace TEXT NOT NULL DEFAULT '慢',
      orientation TEXT NOT NULL DEFAULT 'landscape',
      cover TEXT NOT NULL DEFAULT '',
      emoji TEXT NOT NULL DEFAULT '🎬',
      from_color TEXT NOT NULL DEFAULT '#FFF4D6',
      to_color TEXT NOT NULL DEFAULT '#FFE4C4',
      source TEXT NOT NULL DEFAULT '本地媒体库',
      playable INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS episodes (
      id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      no INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      duration INTEGER NOT NULL DEFAULT 180,
      pace TEXT NOT NULL DEFAULT '慢',
      orientation TEXT,
      file TEXT NOT NULL DEFAULT '',
      cover TEXT NOT NULL DEFAULT '',
      emoji TEXT,
      from_color TEXT,
      to_color TEXT,
      source TEXT NOT NULL DEFAULT '尚未绑定',
      playable INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      device_id TEXT PRIMARY KEY,
      birthday TEXT NOT NULL DEFAULT '2023-06-01',
      birthday_set INTEGER NOT NULL DEFAULT 0,
      custom_daily_sec INTEGER,
      custom_once_sec INTEGER,
      pace_only INTEGER NOT NULL DEFAULT 0,
      block_external_links INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS daily_usage (
      device_id TEXT NOT NULL,
      day_key TEXT NOT NULL,
      used_sec INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (device_id, day_key)
    );
    CREATE TABLE IF NOT EXISTS watch_progress (
      episode_id TEXT PRIMARY KEY,
      collection_id TEXT NOT NULL,
      pos_sec INTEGER NOT NULL DEFAULT 0,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_watch_progress_updated ON watch_progress(updated_at DESC);
    CREATE TABLE IF NOT EXISTS favorites (
      collection_id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_episodes_collection ON episodes(collection_id, no);
    CREATE INDEX IF NOT EXISTS idx_daily_usage_day ON daily_usage(day_key);
    CREATE TABLE IF NOT EXISTS app_releases (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      version_name TEXT NOT NULL,
      version_code INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      storage TEXT NOT NULL DEFAULT 'local',
      file_name TEXT NOT NULL DEFAULT '',
      file_path TEXT NOT NULL DEFAULT '',
      external_url TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0,
      sha256 TEXT NOT NULL DEFAULT '',
      force_update INTEGER NOT NULL DEFAULT 0,
      published INTEGER NOT NULL DEFAULT 1,
      download_count INTEGER NOT NULL DEFAULT 0,
      store_url TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      published_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_app_releases_platform
      ON app_releases(platform, published, version_code);
  `);
  // 渐进迁移：为旧库补上外链视频字段（SQLite 无 ADD COLUMN IF NOT EXISTS）
  const epCols = db.prepare("PRAGMA table_info(episodes)").all() as unknown as { name: string }[];
  const have = new Set(epCols.map((c) => c.name));
  const addColumn = (name: string, ddl: string) => {
    if (!have.has(name)) db.exec(`ALTER TABLE episodes ADD COLUMN ${name} ${ddl}`);
  };
  addColumn("video_url", "TEXT NOT NULL DEFAULT ''");
  addColumn("video_kind", "TEXT NOT NULL DEFAULT ''");
  addColumn("video_platform", "TEXT NOT NULL DEFAULT ''");
  addColumn("video_embed", "TEXT NOT NULL DEFAULT ''");
  addColumn("video_stream", "TEXT NOT NULL DEFAULT ''");
  // 渐进迁移：为旧库补上首启生日完成标记
  const settingsCols = db.prepare("PRAGMA table_info(settings)").all() as unknown as { name: string }[];
  if (!settingsCols.some((c) => c.name === "birthday_set")) {
    db.exec("ALTER TABLE settings ADD COLUMN birthday_set INTEGER NOT NULL DEFAULT 0");
  }
  if (!settingsCols.some((c) => c.name === "block_external_links")) {
    db.exec("ALTER TABLE settings ADD COLUMN block_external_links INTEGER NOT NULL DEFAULT 0");
  }
  // 渐进迁移：将 0.2.13 之前旧默认封面渐变升级为婴幼儿柔和配色，保留自定义色值
  db.prepare("UPDATE collections SET from_color = '#FFF4D6' WHERE LOWER(from_color) = '#fff0dc'").run();
  db.prepare("UPDATE collections SET to_color = '#FFE4C4' WHERE LOWER(to_color) = '#ffd39e'").run();
  db.prepare("UPDATE episodes SET from_color = '#FFF4D6' WHERE LOWER(from_color) = '#fff0dc'").run();
  db.prepare("UPDATE episodes SET to_color = '#FFE4C4' WHERE LOWER(to_color) = '#ffd39e'").run();
  // 渐进迁移：新增「成长」分区（5 岁+）后，原本面向 5 岁及以上的合集补上该分区，
  // 并按所选分区重新派生月龄范围，保证「适用规则由分区自动决定」全局一致
  const oldCols = db.prepare("SELECT id, zones, min_age, max_age FROM collections").all() as unknown as
    Array<{ id: string; zones: string; min_age: number; max_age: number }>;
  const syncCol = db.prepare(
    "UPDATE collections SET zones = ?, min_age = ?, max_age = ? WHERE id = ?"
  );
  for (const row of oldCols) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(row.zones);
    } catch {
      parsed = [];
    }
    const valid = Array.isArray(parsed)
      ? parsed.filter((z): z is Zone => typeof z === "string" && (ZONE_ORDER as string[]).includes(z))
      : [];
    if (valid.length === 0) continue;
    const addGrowth = (row.max_age === 0 || row.max_age >= 60) && !valid.includes("成长");
    const nextZones = addGrowth ? [...valid, "成长" as Zone] : valid;
    const range = ageRangeOfZones(nextZones);
    if (addGrowth || range.minAge !== row.min_age || range.maxAge !== row.max_age) {
      syncCol.run(JSON.stringify(nextZones), range.minAge, range.maxAge, row.id);
    }
  }
  // 启动时清理历史遗留的超限观看记录，仅保留最近 8 条
  db.prepare(TRIM_WATCH_PROGRESS_SQL).run(RECENT_PROGRESS_LIMIT);
  return db;
}

function getDb(): DatabaseSync {
  if (!globalThis.__babyDb) {
    globalThis.__babyDb = openDb();
  }
  return globalThis.__babyDb;
}

function parseJsonArray<T>(raw: string, fallback: T[]): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function rowToCollection(r: CollectionRow): Collection {
  return {
    id: r.id,
    title: r.title,
    desc: r.desc,
    cat: parseJsonArray<string>(r.cat, []),
    zones: parseJsonArray<Collection["zones"][number]>(r.zones, []),
    minAge: r.min_age,
    maxAge: r.max_age,
    pace: r.pace as Collection["pace"],
    orientation: (r.orientation as Collection["orientation"]) ?? undefined,
    cover: r.cover,
    emoji: r.emoji,
    from: r.from_color,
    to: r.to_color,
    source: r.source,
    playable: Boolean(r.playable),
  };
}

function rowToEpisode(r: EpisodeRow): Episode {
  // 外链分集：对外统一返回服务端代理播放地址 /api/video/<id>，双端无需感知外链细节
  const vk = r.video_kind || (r.video_url ? "page" : "");
  const external = Boolean(r.video_url && vk && vk !== "local");
  const ep: Episode = {
    id: r.id,
    collectionId: r.collection_id,
    no: r.no,
    title: r.title,
    duration: r.duration,
    pace: r.pace as Episode["pace"],
    file: external ? `/api/video/${r.id}` : r.file,
    source: r.source,
    playable: Boolean(r.playable),
  };
  if (external) {
    ep.videoUrl = r.video_url;
    ep.videoKind = vk as Episode["videoKind"];
    if (r.video_platform) ep.videoPlatform = r.video_platform;
    if (r.video_embed) ep.videoEmbed = r.video_embed;
    if (r.video_stream) ep.videoStream = r.video_stream;
  }
  if (r.orientation) ep.orientation = r.orientation as Episode["orientation"];
  if (r.cover) ep.cover = r.cover;
  if (r.emoji) ep.emoji = r.emoji;
  if (r.from_color) ep.from = r.from_color;
  if (r.to_color) ep.to = r.to_color;
  return ep;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

// ---------- 合集 ----------
export function listCollections(): Collection[] {
  const rows = getDb()
    .prepare("SELECT * FROM collections ORDER BY sort_order ASC, created_at ASC")
    .all() as unknown as CollectionRow[];
  return rows.map(rowToCollection);
}

export function getCollection(id: string): Collection | null {
  const row = getDb().prepare("SELECT * FROM collections WHERE id = ?").get(id) as
    | unknown as CollectionRow
    | undefined;
  return row ? rowToCollection(row) : null;
}

export function createCollection(input: Omit<Collection, "id">): Collection {
  const db = getDb();
  const id = uid("col");
  const now = Date.now();
  db.prepare(`
    INSERT INTO collections (
      id, title, desc, cat, zones, min_age, max_age, pace, orientation,
      cover, emoji, from_color, to_color, source, playable, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, input.title, input.desc, JSON.stringify(input.cat), JSON.stringify(input.zones),
    input.minAge, input.maxAge, input.pace, input.orientation ?? "landscape",
    input.cover, input.emoji, input.from, input.to, input.source,
    input.playable ? 1 : 0, now, now, now
  );
  return { ...input, id };
}

export function updateCollection(id: string, patch: Partial<Collection>): Collection | null {
  const current = getCollection(id);
  if (!current) return null;
  const next: Collection = { ...current, ...patch, id };
  getDb().prepare(`
    UPDATE collections SET
      title = ?, desc = ?, cat = ?, zones = ?, min_age = ?, max_age = ?,
      pace = ?, orientation = ?, cover = ?, emoji = ?, from_color = ?, to_color = ?,
      source = ?, playable = ?, updated_at = ?
    WHERE id = ?
  `).run(
    next.title, next.desc, JSON.stringify(next.cat), JSON.stringify(next.zones),
    next.minAge, next.maxAge, next.pace, next.orientation ?? "landscape",
    next.cover, next.emoji, next.from, next.to, next.source,
    next.playable ? 1 : 0, Date.now(), id
  );
  return next;
}

export function deleteCollection(id: string): boolean {
  const db = getDb();
  // 与后台确认文案一致：删除合集时级联清理其下分集，避免孤儿分集残留
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM episodes WHERE collection_id = ?").run(id);
    const info = db.prepare("DELETE FROM collections WHERE id = ?").run(id);
    db.exec("COMMIT");
    return Number(info.changes) > 0;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

// ---------- 分集 ----------
export function listEpisodes(collectionId?: string): Episode[] {
  const db = getDb();
  const rows = (
    collectionId
      ? db.prepare("SELECT * FROM episodes WHERE collection_id = ? ORDER BY no ASC, created_at ASC").all(collectionId)
      : db.prepare("SELECT * FROM episodes ORDER BY collection_id ASC, no ASC, created_at ASC").all()
  ) as unknown as EpisodeRow[];
  return rows.map(rowToEpisode);
}

export function getEpisode(id: string): Episode | null {
  const row = getDb().prepare("SELECT * FROM episodes WHERE id = ?").get(id) as
    | unknown as EpisodeRow
    | undefined;
  return row ? rowToEpisode(row) : null;
}

export function createEpisode(input: Omit<Episode, "id">): Episode {
  const db = getDb();
  const id = uid("ep");
  const now = Date.now();
  const videoUrl = input.videoUrl ?? "";
  const videoKind = videoUrl
    ? input.videoKind && input.videoKind !== "local"
      ? input.videoKind
      : "page"
    : "";
  // 外链与本地文件互斥：外链分集不落本地 file，读取时统一映射为 /api/video/<id>
  const external = Boolean(videoUrl);
  const localFile = external || input.file.startsWith("/api/video/") ? "" : input.file;
  db.prepare(`
    INSERT INTO episodes (
      id, collection_id, no, title, duration, pace, orientation, file, cover,
      emoji, from_color, to_color, source, playable, sort_order, created_at, updated_at,
      video_url, video_kind, video_platform, video_embed, video_stream
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, input.collectionId, input.no, input.title, input.duration, input.pace,
    input.orientation ?? null, localFile, input.cover ?? "",
    input.emoji ?? null, input.from ?? null, input.to ?? null,
    input.source, input.playable ? 1 : 0, now, now, now,
    videoUrl, videoKind, input.videoPlatform ?? "", input.videoEmbed ?? "", input.videoStream ?? ""
  );
  return getEpisode(id)!;
}

export function updateEpisode(id: string, patch: Partial<Episode>): Episode | null {
  const current = getEpisode(id);
  if (!current) return null;
  const next: Episode = { ...current, ...patch, id };
  const videoUrl = next.videoUrl ?? "";
  const videoKind = videoUrl
    ? next.videoKind && next.videoKind !== "local"
      ? next.videoKind
      : "page"
    : "";
  const external = Boolean(videoUrl);
  const localFile =
    external || next.file.startsWith("/api/video/") ? "" : next.file;
  getDb().prepare(`
    UPDATE episodes SET
      collection_id = ?, no = ?, title = ?, duration = ?, pace = ?, orientation = ?,
      file = ?, cover = ?, emoji = ?, from_color = ?, to_color = ?, source = ?,
      playable = ?, updated_at = ?,
      video_url = ?, video_kind = ?, video_platform = ?, video_embed = ?, video_stream = ?
    WHERE id = ?
  `).run(
    next.collectionId, next.no, next.title, next.duration, next.pace,
    next.orientation ?? null, localFile, next.cover ?? "",
    next.emoji ?? null, next.from ?? null, next.to ?? null,
    next.source, next.playable ? 1 : 0, Date.now(),
    videoUrl, videoKind, next.videoPlatform ?? "", next.videoEmbed ?? "", next.videoStream ?? "",
    id
  );
  return getEpisode(id);
}

export function deleteEpisode(id: string): boolean {
  const info = getDb().prepare("DELETE FROM episodes WHERE id = ?").run(id);
  return Number(info.changes) > 0;
}

/** 批量删除合集（级联清理其下分集），单事务完成 */
export function deleteCollections(ids: string[]): number {
  const unique = [...new Set(ids.map((s) => s.trim()).filter(Boolean))];
  if (unique.length === 0) return 0;
  const db = getDb();
  db.exec("BEGIN");
  try {
    const delEps = db.prepare("DELETE FROM episodes WHERE collection_id = ?");
    const delCol = db.prepare("DELETE FROM collections WHERE id = ?");
    let deleted = 0;
    for (const id of unique) {
      delEps.run(id);
      if (Number(delCol.run(id).changes) > 0) deleted += 1;
    }
    db.exec("COMMIT");
    return deleted;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/** 批量删除分集，单事务完成 */
export function deleteEpisodes(ids: string[]): number {
  const unique = [...new Set(ids.map((s) => s.trim()).filter(Boolean))];
  if (unique.length === 0) return 0;
  const db = getDb();
  db.exec("BEGIN");
  try {
    const stmt = db.prepare("DELETE FROM episodes WHERE id = ?");
    let deleted = 0;
    for (const id of unique) {
      if (Number(stmt.run(id).changes) > 0) deleted += 1;
    }
    db.exec("COMMIT");
    return deleted;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

// ---------- 设置与用量 ----------
export function getSettings(deviceId: string = DEFAULT_DEVICE_ID): SettingsRow {
  const row = getDb().prepare("SELECT * FROM settings WHERE device_id = ?").get(deviceId) as
    | {
        birthday: string;
        birthday_set: number | null;
        custom_daily_sec: number | null;
        custom_once_sec: number | null;
        pace_only: number;
        block_external_links: number | null;
        updated_at: number;
      }
    | undefined;
  if (!row) {
    return {
      birthday: DEFAULT_BIRTHDAY,
      birthdaySet: false,
      customDailySec: null,
      customOnceSec: null,
      paceOnly: false,
      blockExternalLinks: false,
      updatedAt: 0,
    };
  }
  return {
    birthday: row.birthday,
    birthdaySet: Boolean(row.birthday_set),
    customDailySec: row.custom_daily_sec,
    customOnceSec: row.custom_once_sec,
    paceOnly: Boolean(row.pace_only),
    blockExternalLinks: Boolean(row.block_external_links),
    updatedAt: row.updated_at,
  };
}

export function patchSettings(
  patch: Partial<Omit<SettingsRow, "updatedAt">>,
  deviceId: string = DEFAULT_DEVICE_ID
): SettingsRow {
  const current = getSettings(deviceId);
  const next: SettingsRow = { ...current, ...patch, updatedAt: Date.now() };
  getDb().prepare(`
    INSERT INTO settings (device_id, birthday, birthday_set, custom_daily_sec, custom_once_sec, pace_only, block_external_links, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(device_id) DO UPDATE SET
      birthday = excluded.birthday,
      birthday_set = excluded.birthday_set,
      custom_daily_sec = excluded.custom_daily_sec,
      custom_once_sec = excluded.custom_once_sec,
      pace_only = excluded.pace_only,
      block_external_links = excluded.block_external_links,
      updated_at = excluded.updated_at
  `).run(
    deviceId, next.birthday, next.birthdaySet ? 1 : 0, next.customDailySec, next.customOnceSec,
    next.paceOnly ? 1 : 0, next.blockExternalLinks ? 1 : 0, next.updatedAt
  );
  return next;
}

// ---------- 云端观看记录与收藏（三端共享家庭进度） ----------

export function getWatchProgressMap(): Record<string, WatchProgressRow> {
  const rows = getDb()
    .prepare("SELECT * FROM watch_progress")
    .all() as unknown as Array<{
    episode_id: string;
    collection_id: string;
    pos_sec: number;
    duration_sec: number;
    completed: number;
    updated_at: number;
  }>;
  const out: Record<string, WatchProgressRow> = {};
  for (const r of rows) {
    out[r.episode_id] = {
      episodeId: r.episode_id,
      collectionId: r.collection_id,
      posSec: r.pos_sec,
      durationSec: r.duration_sec,
      completed: Boolean(r.completed),
      updatedAt: r.updated_at,
    };
  }
  return out;
}

/** 批量合并观看进度：同一分集按 updatedAt 取新，避免旧设备覆盖新进度 */
export function mergeWatchProgress(
  entries: WatchProgressRow[],
  limit = 500
): Record<string, WatchProgressRow> {
  const db = getDb();
  const select = db.prepare("SELECT updated_at FROM watch_progress WHERE episode_id = ?");
  const upsert = db.prepare(`
    INSERT INTO watch_progress (episode_id, collection_id, pos_sec, duration_sec, completed, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(episode_id) DO UPDATE SET
      collection_id = excluded.collection_id,
      pos_sec = excluded.pos_sec,
      duration_sec = excluded.duration_sec,
      completed = excluded.completed,
      updated_at = excluded.updated_at
  `);
  db.exec("BEGIN");
  try {
    for (const e of entries.slice(0, limit)) {
      if (!e.episodeId || !e.collectionId || !Number.isFinite(e.updatedAt)) continue;
      const prev = select.get(e.episodeId) as { updated_at: number } | undefined;
      if (prev && prev.updated_at >= e.updatedAt) continue;
      upsert.run(
        e.episodeId, e.collectionId, Math.max(0, Math.round(e.posSec)),
        Math.max(0, Math.round(e.durationSec)), e.completed ? 1 : 0, Math.round(e.updatedAt)
      );
    }
    // 写入最新进度后移除最旧，保证云端与三端本机都只保留最近 8 条
    db.prepare(TRIM_WATCH_PROGRESS_SQL).run(RECENT_PROGRESS_LIMIT);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return getWatchProgressMap();
}

export function listFavorites(): string[] {
  const rows = getDb()
    .prepare("SELECT collection_id FROM favorites ORDER BY created_at DESC")
    .all() as unknown as Array<{ collection_id: string }>;
  return rows.map((r) => r.collection_id);
}

export function setFavorite(collectionId: string, favorited: boolean): string[] {
  const db = getDb();
  if (favorited) {
    db.prepare(`
      INSERT INTO favorites (collection_id, created_at) VALUES (?, ?)
      ON CONFLICT(collection_id) DO NOTHING
    `).run(collectionId, Date.now());
  } else {
    db.prepare("DELETE FROM favorites WHERE collection_id = ?").run(collectionId);
  }
  return listFavorites();
}

export function getDailyUsage(
  dayKey: string,
  deviceId: string = DEFAULT_DEVICE_ID
): number {
  const row = getDb()
    .prepare("SELECT used_sec FROM daily_usage WHERE device_id = ? AND day_key = ?")
    .get(deviceId, dayKey) as { used_sec: number } | undefined;
  return row ? row.used_sec : 0;
}

export function addDailyUsage(
  dayKey: string,
  sec: number,
  deviceId: string = DEFAULT_DEVICE_ID
): number {
  if (sec <= 0) return getDailyUsage(dayKey, deviceId);
  getDb().prepare(`
    INSERT INTO daily_usage (device_id, day_key, used_sec, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(device_id, day_key) DO UPDATE SET
      used_sec = daily_usage.used_sec + excluded.used_sec,
      updated_at = excluded.updated_at
  `).run(deviceId, dayKey, Math.floor(sec), Date.now());
  return getDailyUsage(dayKey, deviceId);
}

export function resetDailyUsage(
  dayKey: string,
  deviceId: string = DEFAULT_DEVICE_ID
): void {
  getDb()
    .prepare("DELETE FROM daily_usage WHERE device_id = ? AND day_key = ?")
    .run(deviceId, dayKey);
}

// ---------- 应用安装包发布（Android APK / HarmonyOS HAP） ----------

/** 服务端内部使用：额外带出本地存储相对路径（不对外暴露） */
export interface AppReleaseRecord extends AppRelease {
  filePath: string;
}

export interface CreateAppReleaseInput {
  platform: AppPlatform;
  versionName: string;
  versionCode: number;
  notes: string;
  storage: AppReleaseStorage;
  fileName: string;
  filePath: string;
  externalUrl: string;
  size: number;
  sha256: string;
  forceUpdate: boolean;
  published: boolean;
  storeUrl: string;
}

function releaseDownloadUrl(platform: string, storage: string, externalUrl: string, id: string): string {
  if (storage === "url" && externalUrl) return externalUrl;
  return `/api/app/download/${platform}?releaseId=${encodeURIComponent(id)}`;
}

function rowToAppRelease(r: AppReleaseRow): AppReleaseRecord {
  return {
    id: r.id,
    platform: (r.platform === "harmony" ? "harmony" : "android") as AppPlatform,
    versionName: r.version_name,
    versionCode: r.version_code,
    notes: r.notes,
    storage: (r.storage === "url" ? "url" : "local") as AppReleaseStorage,
    fileName: r.file_name,
    filePath: r.file_path,
    size: r.size,
    sha256: r.sha256,
    forceUpdate: Boolean(r.force_update),
    published: Boolean(r.published),
    downloadCount: r.download_count,
    storeUrl: r.store_url,
    downloadUrl: releaseDownloadUrl(r.platform, r.storage, r.external_url, r.id),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    publishedAt: r.published_at,
  };
}

export function listAppReleases(platform?: AppPlatform): AppReleaseRecord[] {
  const db = getDb();
  const rows = (
    platform
      ? db
          .prepare(
            "SELECT * FROM app_releases WHERE platform = ? ORDER BY version_code DESC, created_at DESC"
          )
          .all(platform)
      : db
          .prepare(
            "SELECT * FROM app_releases ORDER BY CASE platform WHEN 'android' THEN 0 ELSE 1 END, version_code DESC, created_at DESC"
          )
          .all()
  ) as unknown as AppReleaseRow[];
  return rows.map(rowToAppRelease);
}

export function getAppRelease(id: string): AppReleaseRecord | null {
  const row = getDb().prepare("SELECT * FROM app_releases WHERE id = ?").get(id) as
    | unknown as AppReleaseRow
    | undefined;
  return row ? rowToAppRelease(row) : null;
}

export function findAppReleaseByVersion(
  platform: AppPlatform,
  versionCode: number
): AppReleaseRecord | null {
  const row = getDb()
    .prepare("SELECT * FROM app_releases WHERE platform = ? AND version_code = ? LIMIT 1")
    .get(platform, versionCode) as unknown as AppReleaseRow | undefined;
  return row ? rowToAppRelease(row) : null;
}

/** 每端「最新已发布版本」= 已发布中 versionCode 最大者 */
export function getLatestAppRelease(platform: AppPlatform): AppReleaseRecord | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM app_releases WHERE platform = ? AND published = 1 ORDER BY version_code DESC, created_at DESC LIMIT 1"
    )
    .get(platform) as unknown as AppReleaseRow | undefined;
  return row ? rowToAppRelease(row) : null;
}

export function createAppRelease(input: CreateAppReleaseInput): AppReleaseRecord {
  const db = getDb();
  const id = uid("app");
  const now = Date.now();
  db.prepare(`
    INSERT INTO app_releases (
      id, platform, version_name, version_code, notes, storage, file_name, file_path,
      external_url, size, sha256, force_update, published, download_count, store_url,
      created_at, updated_at, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
  `).run(
    id,
    input.platform,
    input.versionName,
    input.versionCode,
    input.notes,
    input.storage,
    input.fileName,
    input.filePath,
    input.externalUrl,
    input.size,
    input.sha256,
    input.forceUpdate ? 1 : 0,
    input.published ? 1 : 0,
    input.storeUrl,
    now,
    now,
    input.published ? now : 0
  );
  return getAppRelease(id)!;
}

export interface UpdateAppReleasePatch {
  versionName?: string;
  versionCode?: number;
  notes?: string;
  forceUpdate?: boolean;
  published?: boolean;
  storeUrl?: string;
}

export function updateAppRelease(
  id: string,
  patch: UpdateAppReleasePatch
): AppReleaseRecord | null {
  const current = getAppRelease(id);
  if (!current) return null;
  const now = Date.now();
  const next = { ...current, ...patch };
  let publishedAt = current.publishedAt;
  if (patch.published === true && !current.published) publishedAt = now;
  if (patch.published === false) publishedAt = 0;
  getDb()
    .prepare(`
      UPDATE app_releases SET
        version_name = ?, version_code = ?, notes = ?, force_update = ?, published = ?, store_url = ?,
        published_at = ?, updated_at = ?
      WHERE id = ?
    `)
    .run(
      next.versionName,
      next.versionCode,
      next.notes,
      next.forceUpdate ? 1 : 0,
      next.published ? 1 : 0,
      next.storeUrl,
      publishedAt,
      now,
      id
    );
  return getAppRelease(id);
}

export function deleteAppRelease(id: string): AppReleaseRecord | null {
  const current = getAppRelease(id);
  if (!current) return null;
  getDb().prepare("DELETE FROM app_releases WHERE id = ?").run(id);
  return current;
}

export function incrementAppDownloadCount(id: string): void {
  getDb()
    .prepare("UPDATE app_releases SET download_count = download_count + 1 WHERE id = ?")
    .run(id);
}
