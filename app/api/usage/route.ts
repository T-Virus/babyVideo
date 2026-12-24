import {
  clampDailyLimit,
  clampOnceLimit,
  computeAge,
  isDailyLocked,
  ruleOf,
  zoneOf,
} from "@/lib/core";
import { dayKeyOf, deviceIdOf, fail, ok, readJson } from "@/lib/server/api";
import { addDailyUsage, getDailyUsage, getSettings } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const deviceId = deviceIdOf(req);
  const dayKey = dayKeyOf(req);
  return ok({ dayKey, deviceId, usedSec: getDailyUsage(dayKey, deviceId) });
}

// 上报真实观看秒数：服务端按当日上限封顶，防止透支
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const sec = Number(body.sec);
  if (!Number.isFinite(sec) || sec <= 0 || sec > 3600) return fail("sec 必须为 0~3600 之间的正数");

  const deviceId = deviceIdOf(req);
  const dayKey = dayKeyOf(req, body);
  const s = getSettings(deviceId);
  const zone = zoneOf(computeAge(s.birthday, new Date(`${dayKey}T12:00:00`)));
  const dailyLimitSec = clampDailyLimit(s.customDailySec ?? ruleOf(zone).dailySec);
  const onceLimitSec = clampOnceLimit(s.customOnceSec ?? ruleOf(zone).onceSec, zone);
  const used = getDailyUsage(dayKey, deviceId);
  const grant = Math.min(Math.floor(sec), Math.max(0, dailyLimitSec - used), onceLimitSec);
  const next = grant > 0 ? addDailyUsage(dayKey, grant, deviceId) : used;

  return ok({
    dayKey,
    deviceId,
    usedSec: next,
    dailyLimitSec,
    dailyLocked: isDailyLocked(next, dailyLimitSec),
    remainDailySec: Math.max(0, dailyLimitSec - next),
  });
}
