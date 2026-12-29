import {
  clampDailyLimit,
  clampOnceLimit,
  computeAge,
  isDailyLocked,
  ruleOf,
  zoneOf,
} from "@/lib/core";
import { requireAdmin } from "@/lib/server/auth";
import { dayKeyOf, deviceIdOf, fail, ok, readJson } from "@/lib/server/api";
import { getDailyUsage, getSettings, patchSettings } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildProfile(deviceId: string, dayKey: string) {
  const s = getSettings(deviceId);
  const age = computeAge(s.birthday, new Date(`${dayKey}T12:00:00`));
  const zone = zoneOf(age);
  const dailyLimitSec = clampDailyLimit(s.customDailySec ?? ruleOf(zone).dailySec);
  const onceLimitSec = clampOnceLimit(s.customOnceSec ?? ruleOf(zone).onceSec, zone);
  const dailyUsedSec = getDailyUsage(dayKey, deviceId);
  return {
    birthday: s.birthday,
    birthdaySet: s.birthdaySet,
    customDailySec: s.customDailySec,
    customOnceSec: s.customOnceSec,
    paceOnly: s.paceOnly,
    age,
    zone,
    dailyLimitSec,
    onceLimitSec,
    dailyUsedSec,
    dailyLocked: isDailyLocked(dailyUsedSec, dailyLimitSec),
    remainDailySec: Math.max(0, dailyLimitSec - dailyUsedSec),
    dayKey,
    deviceId,
    updatedAt: s.updatedAt,
  };
}

export async function GET(req: Request) {
  return ok(buildProfile(deviceIdOf(req), dayKeyOf(req)));
}

export async function PATCH(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const deviceId = deviceIdOf(req);
  const dayKey = dayKeyOf(req, body);
  const prev = getSettings(deviceId);

  let birthday = prev.birthday;
  if (body.birthday !== undefined) {
    if (typeof body.birthday !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.birthday)) {
      return fail("生日格式必须为 YYYY-MM-DD");
    }
    const [y, m, d] = body.birthday.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
      return fail("生日日期无效");
    }
    birthday = body.birthday;
  }

  const zone = zoneOf(computeAge(birthday, new Date(`${dayKey}T12:00:00`)));
  let customDailySec = prev.customDailySec;
  let customOnceSec = prev.customOnceSec;

  if (body.resetLimits === true) {
    customDailySec = null;
    customOnceSec = null;
  }
  if (body.dailyLimitMin !== undefined) {
    const min = Number(body.dailyLimitMin);
    if (!Number.isFinite(min) || min <= 0) return fail("每日时长不合法");
    customDailySec = clampDailyLimit(min * 60);
  }
  if (body.onceLimitMin !== undefined) {
    const min = Number(body.onceLimitMin);
    if (!Number.isFinite(min) || min <= 0) return fail("单次时长不合法");
    customOnceSec = clampOnceLimit(min * 60, zone);
  }

  const paceOnly =
    typeof body.paceOnly === "boolean" ? body.paceOnly : prev.paceOnly;

  patchSettings(
    { birthday, birthdaySet: body.birthday !== undefined ? true : prev.birthdaySet, customDailySec, customOnceSec, paceOnly },
    deviceId
  );
  return ok(buildProfile(deviceId, dayKey));
}

// 原生端兼容：Android HttpURLConnection 与鸿蒙 http 不支持 PATCH，提供等价 POST 入口
export async function POST(req: Request) {
  return PATCH(req);
}
