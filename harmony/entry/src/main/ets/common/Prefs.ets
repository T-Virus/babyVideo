import { preferences } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';

// 本地轻量配置：服务端地址与授权令牌（全部终端共享家庭额度）

const STORE_NAME: string = 'baby_prefs';
const KEY_BASE: string = 'baby.server.base';
const KEY_ADMIN_TOKEN: string = 'baby.admin.token';
const KEY_PARENT_TOKEN: string = 'baby.parent.token';

export const DEFAULT_BASE: string = 'http://10.0.2.2:3000';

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
