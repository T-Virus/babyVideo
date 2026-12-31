import {
  clampDailyLimit,
  clampOnceLimit,
  computeAge,
  evaluate,
  isDailyLocked,
  ruleOf,
  zoneOf,
  type GateContext,
  type GateResult,
} from "@/lib/core";
import { dayKeyOf, deviceIdOf, fail, ok, readJson } from "@/lib/server/api";
import { getCollection, getDailyUsage, getEpisode, getSettings } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 播放闸门权威判定：Android / 鸿蒙端在起播前调用，Web 端亦复用同一规则
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const episodeId = typeof body.episodeId === "string" ? body.episodeId.trim() : "";
  if (!episodeId) return fail("缺少 episodeId");

  const episode = getEpisode(episodeId);
  const collection = episode ? getCollection(episode.collectionId) : null;
  if (!episode || !collection) return fail("分集或合集不存在", 404);

  const deviceId = deviceIdOf(req);
  const dayKey = dayKeyOf(req, body);
  const s = getSettings(deviceId);
  const age = computeAge(s.birthday, new Date(`${dayKey}T12:00:00`));
  const zone = zoneOf(age);
  const dailyLimitSec = clampDailyLimit(s.customDailySec ?? ruleOf(zone).dailySec);
  const onceLimitSec = clampOnceLimit(s.customOnceSec ?? ruleOf(zone).onceSec, zone);
  const dailyUsedSec = getDailyUsage(dayKey, deviceId);
  const sessionUsedSec =
    typeof body.sessionUsedSec === "number" && body.sessionUsedSec > 0
      ? Math.floor(body.sessionUsedSec)
      : 0;
  const dailyLocked = isDailyLocked(dailyUsedSec, dailyLimitSec);

  const ctx: GateContext = {
    age,
    zone,
    dailyUsedSec,
    sessionUsedSec,
    dailyLimitSec,
    onceLimitSec,
    dailyLocked,
    paceOnly: s.paceOnly,
    blockExternalLinks: s.blockExternalLinks,
  };
  const result: GateResult = evaluate(episode, collection, ctx);

  return ok({
    result,
    episodeId,
    collectionId: collection.id,
    context: {
      age,
      zone,
      dailyUsedSec,
      dailyLimitSec,
      onceLimitSec,
      sessionUsedSec,
      paceOnly: s.paceOnly,
      blockExternalLinks: s.blockExternalLinks,
      dailyLocked,
      remainDailySec: Math.max(0, dailyLimitSec - dailyUsedSec),
      remainOnceSec: Math.max(0, onceLimitSec - sessionUsedSec),
      dayKey,
      deviceId,
    },
  });
}
