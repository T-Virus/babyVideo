import {
  clampDailyLimit,
  clampOnceLimit,
  computeAge,
  isDailyLocked,
  ruleOf,
  zoneOf,
} from "@/lib/core";
import { requireAdmin } from "@/lib/server/auth";
import { dayKeyOf, deviceIdOf, fail, ok, readJson, validateBirthday } from "@/lib/server/api";
import { getDailyUsage, getSettings, patchSettings, resetDailyUsage } from "@/lib/server/db";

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
    blockExternalLinks: s.blockExternalLinks,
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
  // 后台重置今日已看时长：仅清零当天记录，不改动时长上限设置
  if (body.resetDailyUsage === true) {
    resetDailyUsage(dayKeyOf(req), deviceId);
    return ok(buildProfile(deviceId, dayKey));
  }
  const prev = getSettings(deviceId);

  let birthday = prev.birthday;
  if (body.birthday !== undefined) {
    const valid = validateBirthday(body.birthday);
    if (!valid) return fail("请选择宝宝的真实出生日期（YYYY-MM-DD）");
    birthday = valid;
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
  const blockExternalLinks =
    typeof body.blockExternalLinks === "boolean"
      ? body.blockExternalLinks
      : prev.blockExternalLinks;

  patchSettings(
    {
      birthday,
      birthdaySet: body.birthday !== undefined ? true : prev.birthdaySet,
      customDailySec,
      customOnceSec,
      paceOnly,
      blockExternalLinks,
    },
    deviceId
  );
  return ok(buildProfile(deviceId, dayKey));
}

// 原生端兼容：Android HttpURLConnection 与鸿蒙 http 不支持 PATCH，提供等价 POST 入口
export async function POST(req: Request) {
  return PATCH(req);
}
