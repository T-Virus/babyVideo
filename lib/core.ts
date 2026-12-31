// ============================================================
// 核心逻辑层（前端镜像，对应 KMP core）
// 铁律：所有「能不能播 / 能看多久 / 几岁几档」判断只在本层
// ============================================================

import type { Collection, Episode } from "@/lib/data";

export type Zone = "启蒙" | "探索" | "进阶" | "成长";
export type Pace = "极慢" | "慢" | "正常";

export interface Age {
  years: number;
  months: number;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export interface ZoneRule {
  name: Zone;
  onceSec: number;
  dailySec: number;
}

export const ZONE_ORDER: Zone[] = ["启蒙", "探索", "进阶", "成长"];

export const ZONE_RULES: Record<Zone, ZoneRule> = {
  启蒙: { name: "启蒙", onceSec: 10 * 60, dailySec: 20 * 60 },
  探索: { name: "探索", onceSec: 15 * 60, dailySec: 30 * 60 },
  进阶: { name: "进阶", onceSec: 20 * 60, dailySec: 45 * 60 },
  成长: { name: "成长", onceSec: 25 * 60, dailySec: 60 * 60 },
};

// 分区对应的固定月龄区间（maxAge = 0 表示不限上限）
// 启蒙 ≤2 岁 / 探索 3 岁 / 进阶 4 岁 / 成长 ≥5 岁
export interface ZoneAgeRange {
  minAge: number;
  maxAge: number;
}

export const ZONE_AGE_RANGES: Record<Zone, ZoneAgeRange> = {
  启蒙: { minAge: 0, maxAge: 35 },
  探索: { minAge: 36, maxAge: 47 },
  进阶: { minAge: 48, maxAge: 59 },
  成长: { minAge: 60, maxAge: 0 },
};

// 适用规则由所选分区自动派生：最小月龄取最小值、最大月龄取最大值（含不限则不限）
export function ageRangeOfZones(zones: readonly Zone[]): ZoneAgeRange {
  const valid = zones.filter((z) => z in ZONE_AGE_RANGES);
  if (valid.length === 0) return { minAge: 0, maxAge: 0 };
  const minAge = Math.min(...valid.map((z) => ZONE_AGE_RANGES[z].minAge));
  const maxAge = valid.some((z) => ZONE_AGE_RANGES[z].maxAge === 0)
    ? 0
    : Math.max(...valid.map((z) => ZONE_AGE_RANGES[z].maxAge));
  return { minAge, maxAge };
}

// 每日上限硬顶：60 分钟（文档「每日调60→仍≤60硬顶」）
export const HARD_DAILY_CAP_SEC = 60 * 60;
export const MIN_DAILY_LIMIT_SEC = 5 * 60;
// 最近播放 / 观看记录保留上限：超出时按 updatedAt 移除最旧，仅保留最新 8 条（三端一致）
export const RECENT_PROGRESS_LIMIT = 8;

export interface GateContext {
  age: Age;
  zone: Zone;
  dailyUsedSec: number;
  sessionUsedSec: number;
  dailyLimitSec: number;
  onceLimitSec: number;
  dailyLocked: boolean;
  paceOnly: boolean;
  /** 家长控制：禁止打开第三方平台内嵌页面（B 站等已由服务端代理为原生流的除外） */
  blockExternalLinks?: boolean;
  query?: string;
}

export type GateResult = "Allow" | "NotVisible" | "DailyLock" | "OnceLimit";

// 年龄计算：2/29 生日按 2/28 满岁；生日未到不提前进档
export function computeAge(birth: string, today: Date = new Date()): Age {
  const [by, bm, bd] = birth.split("-").map(Number);
  if (!by || !bm || !bd) return { years: 0, months: 0 };
  const effDay = bm === 2 && bd === 29 ? 28 : bd;
  let months = (today.getFullYear() - by) * 12 + (today.getMonth() + 1 - bm);
  if (today.getDate() < effDay) months -= 1;
  months = Math.max(0, months);
  return { years: Math.floor(months / 12), months: months % 12 };
}

// ≤2 岁启蒙 / 3 岁探索 / 4 岁进阶 / ≥5 岁成长
export function zoneOf(age: Age): Zone {
  if (age.years <= 2) return "启蒙";
  if (age.years === 3) return "探索";
  if (age.years === 4) return "进阶";
  return "成长";
}

export function ruleOf(zone: Zone): ZoneRule {
  return ZONE_RULES[zone];
}

// 每日上限钳制：不得高于 60 分钟硬顶，不得低于 5 分钟
export function clampDailyLimit(sec: number): number {
  return Math.max(MIN_DAILY_LIMIT_SEC, Math.min(HARD_DAILY_CAP_SEC, sec));
}

// 单次上限钳制：不得超过分区单次档位上限
export function clampOnceLimit(sec: number, zone: Zone): number {
  const base = ZONE_RULES[zone].onceSec;
  return Math.max(60, Math.min(base, sec));
}

export function ageMonths(age: Age): number {
  return age.years * 12 + age.months;
}

function paceAllowed(pace: Pace, paceOnly: boolean): boolean {
  return !paceOnly || pace === "极慢" || pace === "慢";
}

// 合集可见性过滤（分区 / 月龄 / 慢节奏 / 可播）
export function visibleCollection(c: Collection, ctx: GateContext): boolean {
  if (!c.playable) return false;
  if (!c.zones.includes(ctx.zone)) return false;
  const m = ageMonths(ctx.age);
  if (m < c.minAge) return false;
  if (c.maxAge > 0 && m > c.maxAge) return false;
  if (!paceAllowed(c.pace, ctx.paceOnly)) return false;
  if (ctx.query && !c.title.includes(ctx.query.trim())) return false;
  return true;
}

// 家长控制：第三方平台内嵌页面需单独阻断；已由服务端解析为原生代理流的平台不受影响
export function isBlockedExternalEmbed(e: Episode): boolean {
  if (e.videoKind !== "embed" || !e.videoEmbed) return false;
  if (e.videoPlatform === "bilibili" || /bilibili\.com/i.test(e.videoUrl || "")) return false;
  return true;
}

// 分集可见性：所属合集可见 + 已绑定本地文件 + 慢节奏 + 外链管控
export function visibleEpisode(
  e: Episode,
  c: Collection,
  ctx: GateContext
): boolean {
  if (!visibleCollection(c, ctx)) return false;
  if (!e.playable || !e.file) return false;
  if (!paceAllowed(e.pace, ctx.paceOnly)) return false;
  if (ctx.blockExternalLinks && isBlockedExternalEmbed(e)) return false;
  return true;
}

// 闸门唯一入口：分集播放前必须过 evaluate
export function evaluate(
  e: Episode,
  c: Collection,
  ctx: GateContext
): GateResult {
  if (!visibleEpisode(e, c, ctx)) return "NotVisible";
  if (ctx.dailyLocked || ctx.dailyUsedSec >= ctx.dailyLimitSec) return "DailyLock";
  if (ctx.sessionUsedSec >= ctx.onceLimitSec) return "OnceLimit";
  return "Allow";
}

export function isDailyLocked(dailyUsedSec: number, dailyLimitSec: number): boolean {
  return dailyUsedSec >= dailyLimitSec;
}

// ---------- 选集分段：1~10、11~20…… 依次分组（三端统一） ----------
export const EPISODE_TAB_SIZE = 10;

export interface EpisodeRange<T> {
  label: string;
  from: number;
  to: number;
  items: T[];
}

export function episodeRanges<T extends { no: number }>(
  eps: readonly T[]
): EpisodeRange<T>[] {
  const sorted = [...eps].sort((a, b) => a.no - b.no);
  const out: EpisodeRange<T>[] = [];
  for (let i = 0; i < sorted.length; i += EPISODE_TAB_SIZE) {
    const items = sorted.slice(i, i + EPISODE_TAB_SIZE);
    const from = items[0].no;
    const to = items[items.length - 1].no;
    out.push({ label: `${from}~${to}`, from, to, items });
  }
  return out;
}

export function episodeRangeIndexOfNo<T>(
  ranges: readonly EpisodeRange<T>[],
  no: number
): number {
  const idx = ranges.findIndex((r) => r.from <= no && no <= r.to);
  return idx >= 0 ? idx : 0;
}
