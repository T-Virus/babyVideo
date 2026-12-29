import { isAppPlatform, type AppPlatform } from "@/lib/app-release";
import { isAdmin } from "@/lib/server/auth";
import {
  getAppRelease,
  getLatestAppRelease,
  incrementAppDownloadCount,
  type AppReleaseRecord,
} from "@/lib/server/db";
import { buildPackageResponse, jsonError } from "@/lib/server/app-releases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ platform: string }> };

async function handle(req: Request, ctx: Ctx, method: "GET" | "HEAD"): Promise<Response> {
  const { platform } = await ctx.params;
  if (!isAppPlatform(platform)) return jsonError("platform 必须为 android 或 harmony", 400);
  const p: AppPlatform = platform;
  const sp = new URL(req.url).searchParams;
  const releaseId = sp.get("releaseId")?.trim();

  let release: AppReleaseRecord | null = null;
  if (releaseId) {
    const found = getAppRelease(releaseId);
    if (!found || found.platform !== p) return jsonError("安装包不存在", 404);
    // 指定版本下载：未发布的版本仅允许已授权后台下载
    if (!found.published && !isAdmin(req)) return jsonError("安装包不存在", 404);
    release = found;
  } else {
    release = getLatestAppRelease(p);
    if (!release) return jsonError("该端暂未发布安装包", 404);
  }

  const onDownloadStart = () => {
    try {
      incrementAppDownloadCount(release!.id);
    } catch {
      /* 统计失败不影响下载 */
    }
  };

  if (release.storage === "url") {
    const url = (() => {
      // 外链地址存放在 downloadUrl 中（db 层已构造），本地记录则为 /api/... 形式
      return release!.downloadUrl.startsWith("http://") || release!.downloadUrl.startsWith("https://")
        ? release!.downloadUrl
        : "";
    })();
    if (!url) return jsonError("外链地址无效", 404);
    if (method === "GET") onDownloadStart();
    return new Response(null, {
      status: 302,
      headers: { Location: url, "Cache-Control": "no-store" },
    });
  }

  return buildPackageResponse(req, release, { method, onDownloadStart });
}

export async function GET(req: Request, ctx: Ctx) {
  return handle(req, ctx, "GET");
}

export async function HEAD(req: Request, ctx: Ctx) {
  return handle(req, ctx, "HEAD");
}
