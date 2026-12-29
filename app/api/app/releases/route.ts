import { ok } from "@/lib/server/api";
import { getLatestAppRelease, type AppReleaseRecord } from "@/lib/server/db";
import type { AppPlatform } from "@/lib/app-release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function publicRelease(rec: AppReleaseRecord) {
  const { filePath: _filePath, ...rest } = rec;
  return rest;
}

/** 公开下载页数据：返回两端当前最新已发布版本（未发布的不会出现在这里） */
export async function GET() {
  const android = getLatestAppRelease("android" as AppPlatform);
  const harmony = getLatestAppRelease("harmony" as AppPlatform);
  return ok({
    android: android ? publicRelease(android) : null,
    harmony: harmony ? publicRelease(harmony) : null,
  });
}
