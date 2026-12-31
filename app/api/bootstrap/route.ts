import { computeAge, zoneOf, ruleOf, clampDailyLimit, clampOnceLimit, isDailyLocked, RECENT_PROGRESS_LIMIT } from "@/lib/core";
import { dayKeyOf, deviceIdOf, ok } from "@/lib/server/api";
import {
  getDailyUsage,
  getSettings,
  getWatchProgressMap,
  listCollections,
  listEpisodes,
  listFavorites,
} from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 三端统一启动接口：一次拉取内容、观看设置、云端观看记录与收藏、今日用量
export async function GET(req: Request) {
  const deviceId = deviceIdOf(req);
  const dayKey = dayKeyOf(req);
  const settings = getSettings(deviceId);
  const age = computeAge(settings.birthday, new Date(`${dayKey}T12:00:00`));
  const zone = zoneOf(age);
  const dailyLimitSec = clampDailyLimit(settings.customDailySec ?? ruleOf(zone).dailySec);
  const onceLimitSec = clampOnceLimit(settings.customOnceSec ?? ruleOf(zone).onceSec, zone);
  const dailyUsedSec = getDailyUsage(dayKey, deviceId);
  const progress = getWatchProgressMap();
  const recent = Object.values(progress)
    .filter((p) => p.updatedAt > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, RECENT_PROGRESS_LIMIT);

  return ok({
    collections: listCollections(),
    episodes: listEpisodes(),
    settings: {
      birthday: settings.birthday,
      birthdaySet: settings.birthdaySet,
      customDailySec: settings.customDailySec,
      customOnceSec: settings.customOnceSec,
      paceOnly: settings.paceOnly,
      blockExternalLinks: settings.blockExternalLinks,
      age,
      zone,
      dailyLimitSec,
      onceLimitSec,
      dailyUsedSec,
      dailyLocked: isDailyLocked(dailyUsedSec, dailyLimitSec),
      remainDailySec: Math.max(0, dailyLimitSec - dailyUsedSec),
      dayKey,
      deviceId,
      updatedAt: settings.updatedAt,
    },
    progress,
    recent,
    favorites: listFavorites(),
    serverTime: Date.now(),
  });
}
