// 应用安装包（Android APK / HarmonyOS HAP）发布与在线更新：前后端共享的类型与展示常量

export type AppPlatform = "android" | "harmony";
export type AppReleaseStorage = "local" | "url";

export interface AppRelease {
  id: string;
  platform: AppPlatform;
  versionName: string;
  versionCode: number;
  notes: string;
  storage: AppReleaseStorage;
  /** 原始文件名（展示用） */
  fileName: string;
  /** 字节数；外链发布未填写时为 0 */
  size: number;
  sha256: string;
  forceUpdate: boolean;
  published: boolean;
  downloadCount: number;
  /** 可选：应用市场详情页地址（鸿蒙端优先跳转应用市场更新） */
  storeUrl: string;
  /** 下载地址：本地上传为 /api/app/download/<platform>?releaseId=...，外链为原始地址 */
  downloadUrl: string;
  createdAt: number;
  updatedAt: number;
  publishedAt: number;
}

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

export interface AppVersionInfo {
  platform: AppPlatform;
  currentVersionCode: number | null;
  hasUpdate: boolean;
  forceUpdate: boolean;
  latest: AppLatestRelease | null;
  checkedAt: number;
}

export interface AppPlatformMeta {
  id: AppPlatform;
  label: string;
  short: string;
  emoji: string;
  /** 允许上传的安装包扩展名 */
  extensions: string[];
  accept: string;
  ext: string;
  contentType: string;
  hint: string;
}

export const APP_PLATFORMS: AppPlatformMeta[] = [
  {
    id: "android",
    label: "安卓端",
    short: "Android",
    emoji: "🤖",
    extensions: [".apk"],
    accept: ".apk,application/vnd.android.package-archive",
    ext: ".apk",
    contentType: "application/vnd.android.package-archive",
    hint: "APK 安装包，支持应用内检测更新、下载并拉起系统安装器",
  },
  {
    id: "harmony",
    label: "鸿蒙端",
    short: "HarmonyOS",
    emoji: "🌸",
    extensions: [".hap", ".app"],
    accept: ".hap,.app",
    ext: ".hap",
    contentType: "application/octet-stream",
    hint: "HAP 安装包（或 APP 包），支持应用内检测更新；应用市场链接可优先跳转应用市场更新",
  },
];

export function isAppPlatform(v: unknown): v is AppPlatform {
  return v === "android" || v === "harmony";
}

export function appPlatformMeta(platform: AppPlatform): AppPlatformMeta {
  return APP_PLATFORMS.find((p) => p.id === platform) || APP_PLATFORMS[0];
}

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function formatTime(ms: number): string {
  if (!ms) return "—";
  const d = new Date(ms);
  const p = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
