// ============================================================
// API 公共层：统一响应、参数校验与日期上下文
// 全部终端共享同一家庭额度（default），客户端自报的设备标识一律不采信；日期仅取服务端当天
// ============================================================

import { NextResponse } from "next/server";
import {
  CATEGORIES,
  ZONE_ORDER,
  videoKindLabel,
  type Collection,
  type Episode,
  type Orientation,
  type Pace,
  type VideoKind,
} from "@/lib/data";
import { ageRangeOfZones, type Zone } from "@/lib/core";
import { DEFAULT_DEVICE_ID } from "@/lib/server/db";

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(error: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error }, { status });
}

// 不提供设备配对/凭证管理，所有终端统一落到 default 共享家庭额度
// 客户端自报的 X-Device-Id、X-Device-Token 或 deviceId 参数一律忽略，无法通过换 ID 重置限额
export function deviceIdOf(_req?: Request): string {
  return DEFAULT_DEVICE_ID;
}

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

// 日期以服务端为准：请求里的 dayKey 一律忽略，防止伪造日期重置每日用量
export function dayKeyOf(_req?: Request, _body?: Record<string, unknown>): string {
  return todayKey();
}

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const v = await req.json();
    return v && typeof v === "object" && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** 宝宝生日统一校验：YYYY-MM-DD 真实日期、不早于 2018 年、不晚于今天 */
export function validateBirthday(birthday: unknown): string | null {
  if (typeof birthday !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) {
    return null;
  }
  const [y, m, d] = birthday.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return null;
  }
  if (y < 2018 || dt.getTime() > Date.now()) return null;
  return birthday;
}

/** 0.2.13 婴幼儿配色令牌：新建合集封面默认柔和渐变 */
export const DEFAULT_COVER_FROM = "#FFF4D6";
export const DEFAULT_COVER_TO = "#FFE4C4";

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v.trim() : fallback;
}

function int(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

const ZONES: Zone[] = [...ZONE_ORDER];
const PACES: Pace[] = ["极慢", "慢", "正常"];
const ORIENTATIONS: Orientation[] = ["landscape", "portrait"];
const VIDEO_KINDS: VideoKind[] = ["local", "direct", "hls", "page", "embed"];

// 仅允许 http(s) 绝对地址；空字符串表示清除
function httpUrlField(v: unknown, max = 4096): string | null {
  const s = str(v).slice(0, max);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? s : null;
  } catch {
    return null;
  }
}

// 封面允许本地 / 相对路径或 http(s) 图片链接；空字符串表示清除
function coverField(v: unknown): string | null {
  const s = str(v).slice(0, 2048);
  if (!s) return "";
  if (s.startsWith("/")) return s;
  return httpUrlField(s, 2048);
}

export function parseCollectionPatch(
  raw: Record<string, unknown>
): Partial<Omit<Collection, "id">> | null {
  const patch: Partial<Omit<Collection, "id">> = {};
  if (raw.title !== undefined) {
    const title = str(raw.title);
    if (!title || title.length > 120) return null;
    patch.title = title;
  }
  if (raw.desc !== undefined) patch.desc = str(raw.desc).slice(0, 1000);
  if (raw.cat !== undefined) {
    const cat = Array.isArray(raw.cat)
      ? raw.cat.filter((x): x is string => typeof x === "string" && CATEGORIES.some((c) => c.id === x))
      : [];
    if (cat.length === 0) return null;
    patch.cat = cat;
  }
  if (raw.zones !== undefined) {
    const zones = Array.isArray(raw.zones)
      ? Array.from(
          new Set(
            raw.zones.filter((x): x is Zone => typeof x === "string" && ZONES.includes(x as Zone))
          )
        )
      : [];
    if (zones.length === 0) return null;
    patch.zones = zones;
    // 适用月龄完全由分区派生，不接受手工覆盖
    const range = ageRangeOfZones(zones);
    patch.minAge = range.minAge;
    patch.maxAge = range.maxAge;
  }
  if (raw.pace !== undefined) {
    if (typeof raw.pace !== "string" || !PACES.includes(raw.pace as Pace)) return null;
    patch.pace = raw.pace as Pace;
  }
  if (raw.orientation !== undefined) {
    if (typeof raw.orientation !== "string" || !ORIENTATIONS.includes(raw.orientation as Orientation))
      return null;
    patch.orientation = raw.orientation as Orientation;
  }
  if (raw.cover !== undefined) {
    const cover = coverField(raw.cover);
    if (cover === null) return null;
    patch.cover = cover;
  }
  if (raw.emoji !== undefined) patch.emoji = str(raw.emoji, "🎬") || "🎬";
  if (raw.from !== undefined) patch.from = str(raw.from, DEFAULT_COVER_FROM) || DEFAULT_COVER_FROM;
  if (raw.to !== undefined) patch.to = str(raw.to, DEFAULT_COVER_TO) || DEFAULT_COVER_TO;
  if (raw.source !== undefined) patch.source = str(raw.source, "本地媒体库") || "本地媒体库";
  if (raw.playable !== undefined) patch.playable = Boolean(raw.playable);
  return patch;
}

export function parseCollectionInput(
  raw: Record<string, unknown>
): Omit<Collection, "id"> | null {
  const patch = parseCollectionPatch(raw);
  if (!patch || !patch.title) return null;
  const zones = patch.zones ?? ["启蒙"];
  const range = ageRangeOfZones(zones);
  return {
    title: patch.title,
    desc: patch.desc ?? "陪宝宝一起看这个合集吧。",
    cat: patch.cat ?? [CATEGORIES[0].id],
    zones,
    minAge: range.minAge,
    maxAge: range.maxAge,
    pace: patch.pace ?? "慢",
    orientation: patch.orientation ?? "landscape",
    cover: patch.cover ?? "",
    emoji: patch.emoji ?? "🎬",
    from: patch.from ?? DEFAULT_COVER_FROM,
    to: patch.to ?? DEFAULT_COVER_TO,
    source: patch.source ?? "本地媒体库",
    playable: patch.playable ?? true,
  };
}

export function parseEpisodePatch(
  raw: Record<string, unknown>
): Partial<Omit<Episode, "id">> | null {
  const patch: Partial<Omit<Episode, "id">> = {};
  if (raw.title !== undefined) {
    const title = str(raw.title);
    if (!title || title.length > 120) return null;
    patch.title = title;
  }
  if (raw.collectionId !== undefined) {
    const cid = str(raw.collectionId);
    if (!cid) return null;
    patch.collectionId = cid;
  }
  if (raw.no !== undefined) patch.no = Math.max(1, int(raw.no, 1));
  if (raw.duration !== undefined) patch.duration = Math.max(1, int(raw.duration, 180));
  if (raw.pace !== undefined) {
    if (typeof raw.pace !== "string" || !PACES.includes(raw.pace as Pace)) return null;
    patch.pace = raw.pace as Pace;
  }
  if (raw.orientation !== undefined) {
    if (typeof raw.orientation !== "string" || !ORIENTATIONS.includes(raw.orientation as Orientation))
      return null;
    patch.orientation = raw.orientation as Orientation;
  }
  if (raw.file !== undefined) patch.file = str(raw.file);
  if (raw.cover !== undefined) {
    const cover = coverField(raw.cover);
    if (cover === null) return null;
    patch.cover = cover;
  }
  if (raw.emoji !== undefined) patch.emoji = str(raw.emoji);
  if (raw.from !== undefined) patch.from = str(raw.from);
  if (raw.to !== undefined) patch.to = str(raw.to);
  if (raw.source !== undefined) patch.source = str(raw.source);
  if (raw.playable !== undefined) patch.playable = Boolean(raw.playable);
  if (raw.videoUrl !== undefined) {
    const v = httpUrlField(raw.videoUrl, 2048);
    if (v === null) return null;
    patch.videoUrl = v;
  }
  if (raw.videoKind !== undefined) {
    const k = str(raw.videoKind);
    if (k && !VIDEO_KINDS.includes(k as VideoKind)) return null;
    patch.videoKind = (k || undefined) as VideoKind | undefined;
  }
  if (raw.videoPlatform !== undefined) {
    const p = str(raw.videoPlatform).slice(0, 40);
    if (p && !/^[a-z0-9_-]+$/i.test(p)) return null;
    patch.videoPlatform = p;
  }
  if (raw.videoEmbed !== undefined) {
    const v = httpUrlField(raw.videoEmbed);
    if (v === null) return null;
    patch.videoEmbed = v;
  }
  if (raw.videoStream !== undefined) {
    const v = httpUrlField(raw.videoStream);
    if (v === null) return null;
    patch.videoStream = v;
  }
  return patch;
}

export function parseEpisodeInput(
  raw: Record<string, unknown>
): Omit<Episode, "id"> | null {
  const patch = parseEpisodePatch(raw);
  if (!patch || !patch.title || !patch.collectionId) return null;
  const videoUrl = patch.videoUrl ?? "";
  const external = Boolean(videoUrl);
  const vkind = external
    ? patch.videoKind && patch.videoKind !== "local"
      ? patch.videoKind
      : "page"
    : undefined;
  const base: Omit<Episode, "id"> = {
    collectionId: patch.collectionId,
    title: patch.title,
    no: patch.no ?? 1,
    duration: patch.duration ?? 180,
    pace: patch.pace ?? "慢",
    file: external ? "" : patch.file ?? "",
    source:
      patch.source ??
      (external
        ? `外链 · ${videoKindLabel(vkind, patch.videoPlatform)}`
        : patch.file
        ? "本地媒体库"
        : "尚未绑定"),
    playable: patch.playable ?? Boolean(external || patch.file),
    ...(patch.orientation ? { orientation: patch.orientation } : {}),
    ...(patch.cover ? { cover: patch.cover } : {}),
    ...(patch.emoji ? { emoji: patch.emoji } : {}),
    ...(patch.from ? { from: patch.from } : {}),
    ...(patch.to ? { to: patch.to } : {}),
  };
  if (external) {
    base.videoUrl = videoUrl;
    if (vkind) base.videoKind = vkind;
    if (patch.videoPlatform) base.videoPlatform = patch.videoPlatform;
    if (patch.videoEmbed) base.videoEmbed = patch.videoEmbed;
    if (patch.videoStream) base.videoStream = patch.videoStream;
  }
  return base;
}
