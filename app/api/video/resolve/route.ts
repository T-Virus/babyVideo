import { requireAdmin } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import { resolveExternalVideo, VideoResolveError } from "@/lib/server/video-source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 后台解析外链：直链 / HLS / 平台页面 / 纯净内嵌，返回标题、时长、封面与来源类型
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const url = typeof body.url === "string" ? body.url : "";
  if (!url.trim()) return fail("请填写视频链接");
  try {
    const result = await resolveExternalVideo(url, { saveCover: true });
    return ok(result);
  } catch (e) {
    if (e instanceof VideoResolveError) return fail(e.message, 400);
    console.error("video resolve failed", e);
    const msg = e instanceof Error ? e.message : "解析失败，请检查链接";
    return fail(msg, 502);
  }
}
