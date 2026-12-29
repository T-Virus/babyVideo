// 首启免授权设置生日：三端初始界面只需填写出生年月日，无需后台授权密钥。
// 仅允许首次设置一次；设置完成后如需修改生日，必须走 /api/settings 后台授权。
import {
  clampDailyLimit,
  clampOnceLimit,
  computeAge,
  isDailyLocked,
  ruleOf,
  zoneOf,
} from "@/lib/core";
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

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const deviceId = deviceIdOf(req);
  const dayKey = dayKeyOf(req);
  if (getSettings(deviceId).birthdaySet) {
    return fail("宝宝生日已设置，如需修改请前往家长中心", 403);
  }
  const birthday = body.birthday;
  if (typeof birthday !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) {
    return fail("生日格式必须为 YYYY-MM-DD");
  }
  const [y, m, d] = birthday.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return fail("生日日期无效");
  }
  if (y < 2018 || dt.getTime() > Date.now()) {
    return fail("请选择宝宝的真实出生日期");
  }
  patchSettings({ birthday, birthdaySet: true }, deviceId);
  return ok(buildProfile(deviceId, dayKey));
}
