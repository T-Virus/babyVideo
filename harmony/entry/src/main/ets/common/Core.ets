// ============================================================
// 核心规则（服务端 lib/core.ts 的原生镜像）
// 展示过滤与提前提示用；起播前仍以 /api/gate/evaluate 为权威判定
// ============================================================

import { Age, CollectionItem, EpisodeItem } from './Models';

export interface ZoneRule {
  onceSec: number;
  dailySec: number;
}

export const HARD_DAILY_CAP_SEC: number = 60 * 60;
export const MIN_DAILY_LIMIT_SEC: number = 5 * 60;

export function ruleOf(zone: string): ZoneRule {
  if (zone === '探索') {
    return { onceSec: 15 * 60, dailySec: 30 * 60 };
  }
  if (zone === '进阶') {
    return { onceSec: 20 * 60, dailySec: 45 * 60 };
  }
  return { onceSec: 10 * 60, dailySec: 20 * 60 };
}

// 2/29 生日按 2/28 满岁；生日未到不提前进档
export function computeAge(birth: string, today: Date): Age {
  const parts: string[] = birth.split('-');
  if (parts.length !== 3) {
    return { years: 0, months: 0 };
  }
  const by: number = Number(parts[0]);
  const bm: number = Number(parts[1]);
  const bd: number = Number(parts[2]);
  if (Number.isNaN(by) || Number.isNaN(bm) || Number.isNaN(bd)) {
    return { years: 0, months: 0 };
  }
  const effDay: number = (bm === 2 && bd === 29) ? 28 : bd;
  let months: number = (today.getFullYear() - by) * 12 + (today.getMonth() + 1 - bm);
  if (today.getDate() < effDay) {
    months -= 1;
  }
  if (months < 0) {
    months = 0;
  }
  return { years: Math.floor(months / 12), months: months % 12 };
}

export function zoneOf(age: Age): string {
  if (age.years <= 2) {
    return '启蒙';
  }
  if (age.years === 3) {
    return '探索';
  }
  return '进阶';
}

export function clampDailyLimit(sec: number): number {
  return Math.max(MIN_DAILY_LIMIT_SEC, Math.min(HARD_DAILY_CAP_SEC, sec));
}

export function clampOnceLimit(sec: number, zone: string): number {
  return Math.max(60, Math.min(ruleOf(zone).onceSec, sec));
}

export function ageMonths(age: Age): number {
  return age.years * 12 + age.months;
}

function paceAllowed(pace: string, paceOnly: boolean): boolean {
  return !paceOnly || pace === '极慢' || pace === '慢';
}

export function visibleCollection(c: CollectionItem, age: Age, zone: string, paceOnly: boolean): boolean {
  if (!c.playable) {
    return false;
  }
  if (c.zones.indexOf(zone) < 0) {
    return false;
  }
  const m: number = ageMonths(age);
  if (m < c.minAge) {
    return false;
  }
  if (c.maxAge > 0 && m > c.maxAge) {
    return false;
  }
  if (!paceAllowed(c.pace, paceOnly)) {
    return false;
  }
  return true;
}

export function visibleEpisode(
  e: EpisodeItem,
  c: CollectionItem,
  age: Age,
  zone: string,
  paceOnly: boolean
): boolean {
  if (!visibleCollection(c, age, zone, paceOnly)) {
    return false;
  }
  if (!e.playable || e.file.length === 0) {
    return false;
  }
  if (!paceAllowed(e.pace, paceOnly)) {
    return false;
  }
  return true;
}

// 闸门规则镜像：与服务端 lib/core.ts evaluate 一一对应（仅用于展示过滤，起播仍以服务端为准）
export function evaluate(
  e: EpisodeItem,
  c: CollectionItem,
  age: Age,
  zone: string,
  paceOnly: boolean,
  dailyUsedSec: number,
  dailyLimitSec: number,
  sessionUsedSec: number,
  onceLimitSec: number,
  dailyLocked: boolean
): string {
  if (!visibleEpisode(e, c, age, zone, paceOnly)) {
    return 'NotVisible';
  }
  if (dailyLocked || dailyUsedSec >= dailyLimitSec) {
    return 'DailyLock';
  }
  if (sessionUsedSec >= onceLimitSec) {
    return 'OnceLimit';
  }
  return 'Allow';
}

// 已上传视频走真实播放，其余（演示数据）走封面动效模拟播放
export function isStreamable(file: string): boolean {
  if (file.length === 0) {
    return false;
  }
  return file.startsWith('/api/media/') || file.startsWith('/api/video/') ||
    file.startsWith('http://') || file.startsWith('https://') || file.startsWith('//');
}

export function fmtClock(sec: number): string {
  const s: number = Math.max(0, Math.floor(sec));
  const m: number = Math.floor(s / 60);
  const r: number = s % 60;
  const rs: string = r < 10 ? '0' + r.toString() : r.toString();
  return m.toString() + ':' + rs;
}

export function fmtMinutesCn(sec: number): string {
  const s: number = Math.max(0, Math.floor(sec));
  const m: number = Math.floor(s / 60);
  const r: number = s % 60;
  if (r === 0) {
    return m.toString() + ' 分钟';
  }
  return m.toString() + ' 分 ' + r.toString() + ' 秒';
}

export function ceilMinutes(sec: number): number {
  return Math.ceil(Math.max(0, sec) / 60);
}

/** 合集/分集时长展示：X分钟 或 X分Y秒 */
export function fmtDuration(sec: number): string {
  if (sec <= 0) {
    return '—';
  }
  const s: number = Math.floor(sec);
  const m: number = Math.floor(s / 60);
  const r: number = s % 60;
  if (r > 0) {
    return m.toString() + '分' + r.toString() + '秒';
  }
  return m.toString() + '分钟';
}

export function zoneColor(zone: string): string {
  if (zone === '启蒙') {
    return '#2E8B62';
  }
  if (zone === '探索') {
    return '#2F80ED';
  }
  return '#6A5AE0';
}
