import { fail, ok } from "@/lib/server/api";
import { getLatestAppRelease, type AppReleaseRecord } from "@/lib/server/db";
import { isAppPlatform, type AppLatestRelease, type AppPlatform } from "@/lib/app-release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toLatest(rec: AppReleaseRecord): AppLatestRelease {
  return {
    id: rec.id,
    versionName: rec.versionName,
    versionCode: rec.versionCode,
    notes: rec.notes,
    forceUpdate: rec.forceUpdate,
    size: rec.size,
    sha256: rec.sha256,
    fileName: rec.fileName,
    publishedAt: rec.publishedAt || rec.createdAt,
    downloadUrl: rec.downloadUrl,
    storeUrl: rec.storeUrl,
  };
}

/**
 * 在线更新检查接口（双端共用）
 * GET /api/app/version?platform=android|harmony&versionCode=<当前版本号>
 * 返回 { platform, currentVersionCode, hasUpdate, forceUpdate, latest, checkedAt }
 * 未传 versionCode 时 hasUpdate 表示是否存在已发布版本；latest 为 null 表示该端尚未发布。
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const platform = sp.get("platform") || "";
  if (!isAppPlatform(platform)) return fail("platform 必须为 android 或 harmony");
  const p: AppPlatform = platform;

  const rawCode = sp.get("versionCode") ?? sp.get("currentVersionCode");
  let currentVersionCode: number | null = null;
  if (rawCode !== null && rawCode.trim() !== "") {
    if (!/^\d{1,10}$/.test(rawCode.trim())) {
      return fail("versionCode 必须为非负整数");
    }
    currentVersionCode = Number(rawCode.trim());
  }

  const latestRec = getLatestAppRelease(p);
  if (!latestRec) {
    return ok({
      platform: p,
      currentVersionCode,
      hasUpdate: false,
      forceUpdate: false,
      latest: null,
      checkedAt: Date.now(),
    });
  }

  const hasUpdate = currentVersionCode === null ? true : latestRec.versionCode > currentVersionCode;
  return ok({
    platform: p,
    currentVersionCode,
    hasUpdate,
    forceUpdate: hasUpdate && latestRec.forceUpdate,
    latest: toLatest(latestRec),
    checkedAt: Date.now(),
  });
}
