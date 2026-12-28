// ============================================================
// 服务端 SQLite 数据层（Node 22 内置 node:sqlite，零原生依赖）
// 供 Next.js API 与未来的 Android / 鸿蒙双端共用同一份权威数据
// ============================================================

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  COLLECTIONS as SEED_COLLECTIONS,
  EPISODES as SEED_EPISODES,
  type Collection,
  type Episode,
} from "@/lib/data";

export const DEFAULT_BIRTHDAY = "2023-06-01";
export const DEFAULT_DEVICE_ID = "default";

export interface SettingsRow {
  birthday: string;
  customDailySec: number | null;
  customOnceSec: number | null;
  paceOnly: boolean;
  updatedAt: number;
}

export interface DailyUsageRow {
  deviceId: string;
  dayKey: string;
  usedSec: number;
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
      from_color TEXT NOT NULL DEFAULT '#fff0dc',
      to_color TEXT NOT NULL DEFAULT '#ffd39e',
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
      custom_daily_sec INTEGER,
      custom_once_sec INTEGER,
      pace_only INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS daily_usage (
      device_id TEXT NOT NULL,
      day_key TEXT NOT NULL,
      used_sec INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (device_id, day_key)
    );
    CREATE TABLE IF NOT EXISTS devices (
      device_id TEXT PRIMARY KEY,
      token TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL DEFAULT '',
      paired_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_episodes_collection ON episodes(collection_id, no);
    CREATE INDEX IF NOT EXISTS idx_daily_usage_day ON daily_usage(day_key);
    CREATE INDEX IF NOT EXISTS idx_devices_token ON devices(token);
  `);
  return db;
}

function getDb(): DatabaseSync {
  if (!globalThis.__babyDb) {
    const db = openDb();
    seedIfEmpty(db);
    globalThis.__babyDb = db;
  }
  return globalThis.__babyDb;
}

function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare("SELECT COUNT(*) AS n FROM collections").get() as { n: number };
  if (row.n > 0) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    insertSeed(db);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// 仅执行插入，事务由调用方管理，避免嵌套 BEGIN
function insertSeed(db: DatabaseSync): void {
  const now = Date.now();
  const insCol = db.prepare(`
    INSERT INTO collections (
      id, title, desc, cat, zones, min_age, max_age, pace, orientation,
      cover, emoji, from_color, to_color, source, playable, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insEp = db.prepare(`
    INSERT INTO episodes (
      id, collection_id, no, title, duration, pace, orientation, file, cover,
      emoji, from_color, to_color, source, playable, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  SEED_COLLECTIONS.forEach((c, i) => {
    insCol.run(
      c.id, c.title, c.desc, JSON.stringify(c.cat), JSON.stringify(c.zones),
      c.minAge, c.maxAge, c.pace, c.orientation ?? "landscape",
      c.cover, c.emoji, c.from, c.to, c.source, c.playable ? 1 : 0, i, now, now
    );
  });
  SEED_EPISODES.forEach((e, i) => {
    insEp.run(
      e.id, e.collectionId, e.no, e.title, e.duration, e.pace,
      e.orientation ?? null, e.file, e.cover ?? "",
      e.emoji ?? null, e.from ?? null, e.to ?? null,
      e.source, e.playable ? 1 : 0, i, now, now
    );
  });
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
  const ep: Episode = {
    id: r.id,
    collectionId: r.collection_id,
    no: r.no,
    title: r.title,
    duration: r.duration,
    pace: r.pace as Episode["pace"],
    file: r.file,
    source: r.source,
    playable: Boolean(r.playable),
  };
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
  const info = getDb().prepare("DELETE FROM collections WHERE id = ?").run(id);
  return Number(info.changes) > 0;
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
  db.prepare(`
    INSERT INTO episodes (
      id, collection_id, no, title, duration, pace, orientation, file, cover,
      emoji, from_color, to_color, source, playable, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, input.collectionId, input.no, input.title, input.duration, input.pace,
    input.orientation ?? null, input.file, input.cover ?? "",
    input.emoji ?? null, input.from ?? null, input.to ?? null,
    input.source, input.playable ? 1 : 0, now, now, now
  );
  return { ...input, id };
}

export function updateEpisode(id: string, patch: Partial<Episode>): Episode | null {
  const current = getEpisode(id);
  if (!current) return null;
  const next: Episode = { ...current, ...patch, id };
  getDb().prepare(`
    UPDATE episodes SET
      collection_id = ?, no = ?, title = ?, duration = ?, pace = ?, orientation = ?,
      file = ?, cover = ?, emoji = ?, from_color = ?, to_color = ?, source = ?,
      playable = ?, updated_at = ?
    WHERE id = ?
  `).run(
    next.collectionId, next.no, next.title, next.duration, next.pace,
    next.orientation ?? null, next.file, next.cover ?? "",
    next.emoji ?? null, next.from ?? null, next.to ?? null,
    next.source, next.playable ? 1 : 0, Date.now(), id
  );
  return next;
}

export function deleteEpisode(id: string): boolean {
  const info = getDb().prepare("DELETE FROM episodes WHERE id = ?").run(id);
  return Number(info.changes) > 0;
}

// ---------- 设置与用量 ----------
export function getSettings(deviceId: string = DEFAULT_DEVICE_ID): SettingsRow {
  const row = getDb().prepare("SELECT * FROM settings WHERE device_id = ?").get(deviceId) as
    | {
        birthday: string;
        custom_daily_sec: number | null;
        custom_once_sec: number | null;
        pace_only: number;
        updated_at: number;
      }
    | undefined;
  if (!row) {
    return {
      birthday: DEFAULT_BIRTHDAY,
      customDailySec: null,
      customOnceSec: null,
      paceOnly: false,
      updatedAt: 0,
    };
  }
  return {
    birthday: row.birthday,
    customDailySec: row.custom_daily_sec,
    customOnceSec: row.custom_once_sec,
    paceOnly: Boolean(row.pace_only),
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
    INSERT INTO settings (device_id, birthday, custom_daily_sec, custom_once_sec, pace_only, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(device_id) DO UPDATE SET
      birthday = excluded.birthday,
      custom_daily_sec = excluded.custom_daily_sec,
      custom_once_sec = excluded.custom_once_sec,
      pace_only = excluded.pace_only,
      updated_at = excluded.updated_at
  `).run(
    deviceId, next.birthday, next.customDailySec, next.customOnceSec,
    next.paceOnly ? 1 : 0, next.updatedAt
  );
  return next;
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

export function resetDemoData(): void {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec("DELETE FROM episodes; DELETE FROM collections;");
    insertSeed(db);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// ---------- 设备凭证（由家长 PIN 签发，客户端不可自报 deviceId） ----------

export interface DeviceRow {
  deviceId: string;
  label: string;
  pairedAt: number;
  lastSeen: number;
}

export function pairDevice(label: string): { deviceId: string; token: string } {
  const now = Date.now();
  const deviceId = `dev-${crypto.randomBytes(6).toString("hex")}`;
  const token = crypto.randomBytes(32).toString("hex");
  getDb().prepare(`
    INSERT INTO devices (device_id, token, label, paired_at, last_seen)
    VALUES (?, ?, ?, ?, ?)
  `).run(deviceId, token, label.slice(0, 60), now, now);
  return { deviceId, token };
}

export function deviceIdByToken(token: string): string | null {
  const db = getDb();
  const row = db.prepare("SELECT device_id FROM devices WHERE token = ?").get(token) as
    | { device_id: string }
    | undefined;
  if (!row) return null;
  db.prepare("UPDATE devices SET last_seen = ? WHERE device_id = ?").run(Date.now(), row.device_id);
  return row.device_id;
}

export function listDevices(): DeviceRow[] {
  const rows = getDb()
    .prepare("SELECT device_id, label, paired_at, last_seen FROM devices ORDER BY paired_at DESC")
    .all() as unknown as {
    device_id: string;
    label: string;
    paired_at: number;
    last_seen: number;
  }[];
  return rows.map((r) => ({
    deviceId: r.device_id,
    label: r.label,
    pairedAt: r.paired_at,
    lastSeen: r.last_seen,
  }));
}

export function unpairDevice(deviceId: string): boolean {
  const info = getDb().prepare("DELETE FROM devices WHERE device_id = ?").run(deviceId);
  return Number(info.changes) > 0;
}
