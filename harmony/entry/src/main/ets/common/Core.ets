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
// 最近播放 / 观看记录保留上限：超出时按 updatedAt 移除最旧，仅保留最新 8 条（三端一致）
export const RECENT_PROGRESS_LIMIT: number = 8;

export const ZONE_ORDER: string[] = ['启蒙', '探索', '进阶', '成长'];

// 分区对应的固定月龄区间（maxAge = 0 表示不限上限）
export const ZONE_AGE_RANGES: Record<string, number[]> = {
  '启蒙': [0, 35],
  '探索': [36, 47],
  '进阶': [48, 59],
  '成长': [60, 0],
};

export function ageRangeOfZones(zones: string[]): number[] {
  const valid: string[] = zones.filter((z: string) => ZONE_AGE_RANGES[z] !== undefined);
  if (valid.length === 0) {
    return [0, 0];
  }
  let minAge: number = Number.MAX_SAFE_INTEGER;
  let unbounded: boolean = false;
  let maxAge: number = 0;
  for (let i = 0; i < valid.length; i++) {
    const range: number[] = ZONE_AGE_RANGES[valid[i]];
    minAge = Math.min(minAge, range[0]);
    if (range[1] === 0) {
      unbounded = true;
    } else {
      maxAge = Math.max(maxAge, range[1]);
    }
  }
  return [minAge, unbounded ? 0 : maxAge];
}

export function ruleOf(zone: string): ZoneRule {
  if (zone === '探索') {
    return { onceSec: 15 * 60, dailySec: 30 * 60 };
  }
  if (zone === '进阶') {
    return { onceSec: 20 * 60, dailySec: 45 * 60 };
  }
  if (zone === '成长') {
    return { onceSec: 25 * 60, dailySec: 60 * 60 };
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
  if (age.years === 4) {
    return '进阶';
  }
  return '成长';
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

/** 家长控制：禁止打开第三方平台内嵌页面（B 站等已由服务端代理为原生流的除外） */
export function isBlockedExternalEmbed(e: EpisodeItem): boolean {
  const url: string = e.videoUrl ?? '';
  const platform: string = e.videoPlatform ?? '';
  return e.videoKind === 'embed' && (e.videoEmbed ?? '').length > 0 &&
    platform.toLowerCase() !== 'bilibili' &&
    url.toLowerCase().indexOf('bilibili.com') < 0;
}

export function visibleEpisode(
  e: EpisodeItem,
  c: CollectionItem,
  age: Age,
  zone: string,
  paceOnly: boolean,
  blockExternalLinks: boolean = false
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
  if (blockExternalLinks && isBlockedExternalEmbed(e)) {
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
  dailyLocked: boolean,
  blockExternalLinks: boolean = false
): string {
  if (!visibleEpisode(e, c, age, zone, paceOnly, blockExternalLinks)) {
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
    return '#247A55';
  }
  if (zone === '探索') {
    return '#1F6CC9';
  }
  if (zone === '成长') {
    return '#B45309';
  }
  return '#5B4BC4';
}

/** 选集分段：每 10 集一组，标签按真实集号生成（1~10、11~20……），三端统一 */
export const EPISODE_TAB_SIZE: number = 10;

export interface EpisodeRange<T> {
  label: string;
  from: number;
  to: number;
  items: T[];
}

export function episodeRanges<T>(eps: T[], noOf: (e: T) => number): EpisodeRange<T>[] {
  const sorted: T[] = eps.slice().sort((a: T, b: T) => noOf(a) - noOf(b));
  const out: EpisodeRange<T>[] = [];
  for (let i: number = 0; i < sorted.length; i += EPISODE_TAB_SIZE) {
    const items: T[] = sorted.slice(i, Math.min(i + EPISODE_TAB_SIZE, sorted.length));
    const from: number = noOf(items[0]);
    const to: number = noOf(items[items.length - 1]);
    out.push({ label: from.toString() + '~' + to.toString(), from: from, to: to, items: items });
  }
  return out;
}

export function episodeRangeIndex<T>(ranges: EpisodeRange<T>[], no: number): number {
  for (let i: number = 0; i < ranges.length; i++) {
    if (ranges[i].from <= no && no <= ranges[i].to) {
      return i;
    }
  }
  return 0;
}
