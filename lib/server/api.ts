// ============================================================
// API 公共层：统一响应、参数校验、设备与日期上下文
// 双端（Android / 鸿蒙）通过 X-Device-Id 隔离各自的设置与用量
// ============================================================

import { NextResponse } from "next/server";
import { CATEGORIES, type Collection, type Episode, type Orientation, type Pace } from "@/lib/data";
import type { Zone } from "@/lib/core";
import { DEFAULT_DEVICE_ID } from "@/lib/server/db";

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(error: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error }, { status });
}

export function deviceIdOf(req: Request): string {
  const h = req.headers.get("x-device-id")?.trim();
  const q = new URL(req.url).searchParams.get("deviceId")?.trim();
  const id = h || q || DEFAULT_DEVICE_ID;
  return /^[a-zA-Z0-9_-]{1,64}$/.test(id) ? id : DEFAULT_DEVICE_ID;
}

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function dayKeyOf(req: Request, body?: Record<string, unknown>): string {
  const fromBody = typeof body?.dayKey === "string" ? body.dayKey.trim() : "";
  const fromQuery = new URL(req.url).searchParams.get("dayKey")?.trim() || "";
  const key = fromBody || fromQuery || todayKey();
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : todayKey();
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

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v.trim() : fallback;
}

function int(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

const ZONES: Zone[] = ["启蒙", "探索", "进阶"];
const PACES: Pace[] = ["极慢", "慢", "正常"];
const ORIENTATIONS: Orientation[] = ["landscape", "portrait"];

export function parseCollectionPatch(
  raw: Record<string, unknown>
): Partial<Omit<Collection, "id">> | null {
  const patch: Partial<Omit<Collection, "id">> = {};
  if (raw.title !== undefined) {
    const title = str(raw.title);
    if (!title) return null;
    patch.title = title;
  }
  if (raw.desc !== undefined) patch.desc = str(raw.desc);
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
  }
  if (raw.minAge !== undefined) patch.minAge = Math.max(0, int(raw.minAge));
  if (raw.maxAge !== undefined) patch.maxAge = Math.max(0, int(raw.maxAge));
  if (raw.pace !== undefined) {
    if (typeof raw.pace !== "string" || !PACES.includes(raw.pace as Pace)) return null;
    patch.pace = raw.pace as Pace;
  }
  if (raw.orientation !== undefined) {
    if (typeof raw.orientation !== "string" || !ORIENTATIONS.includes(raw.orientation as Orientation))
      return null;
    patch.orientation = raw.orientation as Orientation;
  }
  if (raw.cover !== undefined) patch.cover = str(raw.cover);
  if (raw.emoji !== undefined) patch.emoji = str(raw.emoji, "🎬") || "🎬";
  if (raw.from !== undefined) patch.from = str(raw.from, "#fff0dc") || "#fff0dc";
  if (raw.to !== undefined) patch.to = str(raw.to, "#ffd39e") || "#ffd39e";
  if (raw.source !== undefined) patch.source = str(raw.source, "本地媒体库") || "本地媒体库";
  if (raw.playable !== undefined) patch.playable = Boolean(raw.playable);
  return patch;
}

export function parseCollectionInput(
  raw: Record<string, unknown>
): Omit<Collection, "id"> | null {
  const patch = parseCollectionPatch(raw);
  if (!patch || !patch.title) return null;
  return {
    title: patch.title,
    desc: patch.desc ?? "陪宝宝一起看这个合集吧。",
    cat: patch.cat ?? [CATEGORIES[0].id],
    zones: patch.zones ?? ["启蒙"],
    minAge: patch.minAge ?? 0,
    maxAge: patch.maxAge ?? 0,
    pace: patch.pace ?? "慢",
    orientation: patch.orientation ?? "landscape",
    cover: patch.cover ?? "",
    emoji: patch.emoji ?? "🎬",
    from: patch.from ?? "#fff0dc",
    to: patch.to ?? "#ffd39e",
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
    if (!title) return null;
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
  if (raw.cover !== undefined) patch.cover = str(raw.cover);
  if (raw.emoji !== undefined) patch.emoji = str(raw.emoji);
  if (raw.from !== undefined) patch.from = str(raw.from);
  if (raw.to !== undefined) patch.to = str(raw.to);
  if (raw.source !== undefined) patch.source = str(raw.source);
  if (raw.playable !== undefined) patch.playable = Boolean(raw.playable);
  return patch;
}

export function parseEpisodeInput(
  raw: Record<string, unknown>
): Omit<Episode, "id"> | null {
  const patch = parseEpisodePatch(raw);
  if (!patch || !patch.title || !patch.collectionId) return null;
  return {
    collectionId: patch.collectionId,
    title: patch.title,
    no: patch.no ?? 1,
    duration: patch.duration ?? 180,
    pace: patch.pace ?? "慢",
    file: patch.file ?? "",
    source: patch.source ?? (patch.file ? "本地媒体库" : "尚未绑定"),
    playable: patch.playable ?? Boolean(patch.file),
    ...(patch.orientation ? { orientation: patch.orientation } : {}),
    ...(patch.cover ? { cover: patch.cover } : {}),
    ...(patch.emoji ? { emoji: patch.emoji } : {}),
    ...(patch.from ? { from: patch.from } : {}),
    ...(patch.to ? { to: patch.to } : {}),
  };
}
