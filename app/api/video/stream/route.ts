import { proxyRemote, verifyStreamParams } from "@/lib/server/video-source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 签名流代理：仅代理外链分集或 HLS 播放列表派生出的地址（防开放代理）
export async function GET(req: Request) {
  const url = new URL(req.url);
  const u = url.searchParams.get("u") || "";
  const r = url.searchParams.get("r") || "";
  const s = url.searchParams.get("s") || "";
  const verified = verifyStreamParams(u, r, s);
  if (!verified) return new Response("Forbidden", { status: 403 });
  return proxyRemote(verified.url, req, verified.referer);
}
