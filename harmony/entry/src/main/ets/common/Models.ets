// ============================================================
// 与服务端 /api/* 契约一致的数据模型（与 Android / Web 端字段一一对应）
// ============================================================

export interface Age {
  years: number;
  months: number;
}

export interface CollectionItem {
  id: string;
  title: string;
  desc: string;
  cat: string[];
  zones: string[];
  minAge: number;
  maxAge: number;
  pace: string;
  orientation: string;
  cover: string;
  emoji: string;
  from: string;
  to: string;
  source: string;
  playable: boolean;
}

export interface EpisodeItem {
  id: string;
  collectionId: string;
  no: number;
  title: string;
  duration: number;
  pace: string;
  orientation?: string;
  file: string;
  cover?: string;
  emoji?: string;
  from?: string;
  to?: string;
  source: string;
  playable: boolean;
  videoUrl?: string;
  videoKind?: string;
  videoPlatform?: string;
  videoEmbed?: string;
  videoStream?: string;
}

export interface SettingsProfile {
  birthday: string;
  birthdaySet: boolean;
  customDailySec: number | null;
  customOnceSec: number | null;
  paceOnly: boolean;
  blockExternalLinks?: boolean;
  age: Age;
  zone: string;
  dailyLimitSec: number;
  onceLimitSec: number;
  dailyUsedSec: number;
  dailyLocked: boolean;
  remainDailySec: number;
  dayKey: string;
}

export interface BootstrapData {
  collections: CollectionItem[];
  episodes: EpisodeItem[];
  settings: SettingsProfile;
  favorites?: string[];
  progress?: Record<string, WatchProgressEntry>;
}

export interface PlaybackQuality {
  id: string;
  label: string;
  height: number;
  bandwidth: number;
  url: string;
}

export interface PlaybackSource {
  type: string;
  platform: string;
  url: string;
  qualities: PlaybackQuality[];
}

export interface PlaybackManifest {
  videoId: string;
  title: string;
  episode: number;
  defaultQuality: string;
  sources: PlaybackSource[];
  supportsSpeed: boolean;
}

export const PLAYBACK_SPEEDS: number[] = [0.75, 1, 1.25, 1.5, 2];

export interface WatchProgressEntry {
  collectionId: string;
  posSec: number;
  durationSec: number;
  updatedAt: number;
  completed?: boolean;
}

export interface ProgressSyncItem extends WatchProgressEntry {
  episodeId: string;
}

export interface FavoritesData {
  favorites: string[];
}

export interface ProgressSyncData {
  progress: Record<string, WatchProgressEntry>;
}

export interface PlaybackManifestEnvelope {
  ok: boolean;
  data?: PlaybackManifest;
  error?: string;
}

export interface FavoritesEnvelope {
  ok: boolean;
  data?: FavoritesData;
  error?: string;
}

export interface ProgressSyncEnvelope {
  ok: boolean;
  data?: ProgressSyncData;
  error?: string;
}

export interface GateContext {
  age: Age;
  zone: string;
  dailyUsedSec: number;
  dailyLimitSec: number;
  onceLimitSec: number;
  sessionUsedSec: number;
  paceOnly: boolean;
  dailyLocked: boolean;
  remainDailySec: number;
  remainOnceSec: number;
  dayKey: string;
  deviceId: string;
}

export interface GateData {
  result: string;
  episodeId: string;
  collectionId: string;
  context: GateContext;
}

export interface UsageResult {
  dayKey: string;
  deviceId: string;
  usedSec: number;
  dailyLimitSec: number;
  dailyLocked: boolean;
  remainDailySec: number;
}

// ---------- 在线更新（/api/app/version） ----------

export interface AppLatestRelease {
  id: string;
  versionName: string;
  versionCode: number;
  notes: string;
  forceUpdate: boolean;
  size: number;
  sha256: string;
  fileName: string;
  publishedAt: number;
  downloadUrl: string;
  storeUrl: string;
}

export interface AppUpdateInfo {
  platform: string;
  currentVersionCode: number | null;
  hasUpdate: boolean;
  forceUpdate: boolean;
  latest: AppLatestRelease | null;
  checkedAt: number;
}

// ---------- 请求体 ----------

export interface GateRequest {
  episodeId: string;
  sessionUsedSec: number;
  dayKey: string;
}

export interface UsageRequest {
  sec: number;
  dayKey: string;
}

export interface SettingsPatch {
  birthday?: string;
  dailyLimitMin?: number;
  onceLimitMin?: number;
  paceOnly?: boolean;
  blockExternalLinks?: boolean;
  resetLimits?: boolean;
}

// ---------- 响应外壳 ----------

export interface BootstrapEnvelope {
  ok: boolean;
  data?: BootstrapData;
  error?: string;
}

export interface GateEnvelope {
  ok: boolean;
  data?: GateData;
  error?: string;
}

export interface UsageEnvelope {
  ok: boolean;
  data?: UsageResult;
  error?: string;
}

export interface SettingsEnvelope {
  ok: boolean;
  data?: SettingsProfile;
  error?: string;
}

export interface ErrorEnvelope {
  ok: boolean;
  error?: string;
}

export function emptySettings(): SettingsProfile {
  return {
    birthday: '',
    birthdaySet: false,
    customDailySec: null,
    customOnceSec: null,
    paceOnly: false,
    blockExternalLinks: false,
    age: { years: 0, months: 0 },
    zone: '启蒙',
    dailyLimitSec: 0,
    onceLimitSec: 0,
    dailyUsedSec: 0,
    dailyLocked: false,
    remainDailySec: 0,
    dayKey: ''
  };
}

export function emptyEpisode(): EpisodeItem {
  return {
    id: '',
    collectionId: '',
    no: 1,
    title: '',
    duration: 0,
    pace: '慢',
    file: '',
    source: '',
    playable: false
  };
}

export function emptyCollection(): CollectionItem {
  return {
    id: '',
    title: '',
    desc: '',
    cat: [],
    zones: [],
    minAge: 0,
    maxAge: 0,
    pace: '慢',
    orientation: 'landscape',
    cover: '',
    emoji: '🎬',
    from: '#FFEFB9',
    to: '#F8D5C4',
    source: '',
    playable: false
  };
}
