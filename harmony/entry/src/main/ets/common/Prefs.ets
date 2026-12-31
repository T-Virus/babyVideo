import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';

// 本地轻量配置：服务端地址与授权令牌（全部终端共享家庭额度）

const STORE_NAME: string = 'baby_prefs';
const KEY_BASE: string = 'baby.server.base';
const KEY_ADMIN_TOKEN: string = 'baby.admin.token';
const KEY_PARENT_TOKEN: string = 'baby.parent.token';
const KEY_WATCH_PROGRESS: string = 'baby.watch.progress';
const KEY_AUTO_NEXT: string = 'baby.auto.next';
const KEY_ACTIVE_CAT: string = 'baby.active.cat';
const KEY_ACTIVE_RANGE: string = 'baby.active.range';
const KEY_PLAYER_QUALITY: string = 'baby.player.quality';
const KEY_PLAYER_SPEED: string = 'baby.player.speed';
const MAX_ACTIVE_RANGES: number = 100;

/** 服务端地址固定：家庭服务器公网 IP，三端写死，首启无需填写 */
export const DEFAULT_BASE: string = 'http://47.96.161.5';

let store: preferences.Preferences | null = null;

export async function initPrefs(context: common.UIAbilityContext): Promise<void> {
  if (store === null) {
    store = await preferences.getPreferences(context, STORE_NAME);
  }
}

export function normalizeBase(raw: string): string {
  let s: string = raw.trim();
  if (s.length === 0) {
    return DEFAULT_BASE;
  }
  if (!s.startsWith('http://') && !s.startsWith('https://')) {
    s = 'http://' + s;
  }
  while (s.endsWith('/')) {
    s = s.substring(0, s.length - 1);
  }
  return s;
}

export function getServerBase(): string {
  if (store === null) {
    return DEFAULT_BASE;
  }
  const v: string = store.getSync(KEY_BASE, '') as string;
  return v.length > 0 ? v : DEFAULT_BASE;
}

export function setServerBase(base: string): void {
  if (store === null) {
    return;
  }
  store.putSync(KEY_BASE, normalizeBase(base));
  store.flush().then(() => {
  }).catch(() => {
  });
}

export function getAdminToken(): string {
  if (store === null) {
    return '';
  }
  return store.getSync(KEY_ADMIN_TOKEN, '') as string;
}

export function setAdminToken(token: string): void {
  if (store === null) {
    return;
  }
  store.putSync(KEY_ADMIN_TOKEN, token);
  store.flush().then(() => {
  }).catch(() => {
  });
}

export function getParentToken(): string {
  if (store === null) {
    return '';
  }
  return store.getSync(KEY_PARENT_TOKEN, '') as string;
}

export function setParentToken(token: string): void {
  if (store === null) {
    return;
  }
  store.putSync(KEY_PARENT_TOKEN, token);
  store.flush().then(() => {
  }).catch(() => {
  });
}

/** 本机观看进度 JSON（与 Web / Android 使用相同键名与字段） */
export function getWatchProgressRaw(): string {
  if (store === null) {
    return '{}';
  }
  return store.getSync(KEY_WATCH_PROGRESS, '{}') as string;
}

export function setWatchProgressRaw(raw: string): void {
  if (store === null) {
    return;
  }
  store.putSync(KEY_WATCH_PROGRESS, raw);
  store.flush().then(() => {
  }).catch(() => {
  });
}

/** 播完自动下一集开关，默认开启 */
export function getAutoNext(): boolean {
  if (store === null) {
    return true;
  }
  return (store.getSync(KEY_AUTO_NEXT, '1') as string) !== '0';
}

export function setAutoNext(enabled: boolean): void {
  if (store === null) {
    return;
  }
  store.putSync(KEY_AUTO_NEXT, enabled ? '1' : '0');
  store.flush().then(() => {
  }).catch(() => {
  });
}

/** 首页选中的分类 id，返回首页时恢复（三端统一本机偏好） */
export function getActiveCat(): string {
  if (store === null) {
    return '';
  }
  return store.getSync(KEY_ACTIVE_CAT, '') as string;
}

export function setActiveCat(catId: string): void {
  if (store === null) {
    return;
  }
  store.putSync(KEY_ACTIVE_CAT, catId);
  store.flush().then(() => {
  }).catch(() => {
  });
}

/** 播放页清晰度偏好（"auto" 或 "720p"） */
export function getPlayerQuality(): string {
  if (store === null) {
    return 'auto';
  }
  const v: string = store.getSync(KEY_PLAYER_QUALITY, 'auto') as string;
  return v.length > 0 ? v : 'auto';
}

export function setPlayerQuality(id: string): void {
  if (store === null) {
    return;
  }
  store.putSync(KEY_PLAYER_QUALITY, id.length > 0 ? id : 'auto');
  store.flush().then(() => {
  }).catch(() => {
  });
}

/** 播放页倍速偏好 */
export function getPlayerSpeed(): number {
  if (store === null) {
    return 1;
  }
  const v: number = Number(store.getSync(KEY_PLAYER_SPEED, '1') as string);
  return [0.75, 1, 1.25, 1.5, 2].includes(v) ? v : 1;
}

export function setPlayerSpeed(speed: number): void {
  if (store === null) {
    return;
  }
  store.putSync(KEY_PLAYER_SPEED, String(speed));
  store.flush().then(() => {
  }).catch(() => {
  });
}

function readActiveRanges(): Record<string, number> {
  const out: Record<string, number> = {};
  if (store === null) {
    return out;
  }
  const raw: string = store.getSync(KEY_ACTIVE_RANGE, '{}') as string;
  try {
    const parsed: Record<string, number> = JSON.parse(raw) as Record<string, number>;
    if (parsed === null || typeof parsed !== 'object') {
      return out;
    }
    const keys: string[] = Object.keys(parsed);
    for (let i: number = 0; i < keys.length; i++) {
      const n: number = Number(parsed[keys[i]]);
      if (Number.isInteger(n) && n >= 0) {
        out[keys[i]] = n;
      }
    }
  } catch (e) {
    // 忽略损坏数据
  }
  return out;
}

/** 某合集手动选中的选集分段索引；null 表示从未手动选过（按上次播放定位），0 表示「全部」 */
export function getActiveRange(collectionId: string): number | null {
  if (collectionId.length === 0) {
    return null;
  }
  const map: Record<string, number> = readActiveRanges();
  const hit: number | undefined = map[collectionId];
  return hit !== undefined ? hit : null;
}

export function setActiveRange(collectionId: string, index: number): void {
  if (store === null || collectionId.length === 0) {
    return;
  }
  const map: Record<string, number> = readActiveRanges();
  map[collectionId] = Math.max(0, Math.floor(index));
  const keys: string[] = Object.keys(map);
  const dropped: number = keys.length > MAX_ACTIVE_RANGES ? keys.length - MAX_ACTIVE_RANGES : 0;
  const kept: Record<string, number> = {};
  for (let i: number = dropped; i < keys.length; i++) {
    kept[keys[i]] = map[keys[i]];
  }
  store.putSync(KEY_ACTIVE_RANGE, JSON.stringify(kept));
  store.flush().then(() => {
  }).catch(() => {
  });
}
