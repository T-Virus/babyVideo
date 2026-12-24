// ============================================================
// 核心逻辑层（前端镜像，对应 KMP core）
// 铁律：所有「能不能播 / 能看多久 / 几岁几档」判断只在本层
// ============================================================

import type { Collection, Episode } from "@/lib/data";

export type Zone = "启蒙" | "探索" | "进阶";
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

export const ZONE_RULES: Record<Zone, ZoneRule> = {
  启蒙: { name: "启蒙", onceSec: 10 * 60, dailySec: 20 * 60 },
  探索: { name: "探索", onceSec: 15 * 60, dailySec: 30 * 60 },
  进阶: { name: "进阶", onceSec: 20 * 60, dailySec: 45 * 60 },
};

// 每日上限硬顶：60 分钟（文档「每日调60→仍≤60硬顶」）
export const HARD_DAILY_CAP_SEC = 60 * 60;
export const MIN_DAILY_LIMIT_SEC = 5 * 60;

export interface GateContext {
  age: Age;
  zone: Zone;
  dailyUsedSec: number;
  sessionUsedSec: number;
  dailyLimitSec: number;
  onceLimitSec: number;
  dailyLocked: boolean;
  paceOnly: boolean;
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

// ≤2 岁启蒙 / 3 岁探索 / ≥4 岁进阶
export function zoneOf(age: Age): Zone {
  if (age.years <= 2) return "启蒙";
  if (age.years === 3) return "探索";
  return "进阶";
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

// 分集可见性：所属合集可见 + 已绑定本地文件 + 慢节奏
export function visibleEpisode(
  e: Episode,
  c: Collection,
  ctx: GateContext
): boolean {
  if (!visibleCollection(c, ctx)) return false;
  if (!e.playable || !e.file) return false;
  if (!paceAllowed(e.pace, ctx.paceOnly)) return false;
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
