import { computeAge, zoneOf, ruleOf, clampDailyLimit, clampOnceLimit, isDailyLocked } from "@/lib/core";
import { dayKeyOf, deviceIdOf, ok } from "@/lib/server/api";
import { getDailyUsage, getSettings, listCollections, listEpisodes } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 双端统一启动接口：一次拉取内容、观看设置与今日用量
export async function GET(req: Request) {
  const deviceId = deviceIdOf(req);
  const dayKey = dayKeyOf(req);
  const settings = getSettings(deviceId);
  const age = computeAge(settings.birthday, new Date(`${dayKey}T12:00:00`));
  const zone = zoneOf(age);
  const dailyLimitSec = clampDailyLimit(settings.customDailySec ?? ruleOf(zone).dailySec);
  const onceLimitSec = clampOnceLimit(settings.customOnceSec ?? ruleOf(zone).onceSec, zone);
  const dailyUsedSec = getDailyUsage(dayKey, deviceId);

  return ok({
    collections: listCollections(),
    episodes: listEpisodes(),
    settings: {
      birthday: settings.birthday,
      birthdaySet: settings.birthdaySet,
      customDailySec: settings.customDailySec,
      customOnceSec: settings.customOnceSec,
      paceOnly: settings.paceOnly,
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
    serverTime: Date.now(),
  });
}
