import {
  clearLoginFailures,
  cookieHeader,
  issueToken,
  loginThrottled,
  recordLoginFailure,
  verifyKey,
} from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (loginThrottled(req)) return fail("尝试次数过多，请 1 分钟后再试", 429);
  const body = await readJson(req);
  const key = body?.key ?? body?.adminKey;
  if (!verifyKey(key)) {
    recordLoginFailure(req);
    return fail("后台授权密钥不正确", 401);
  }
  clearLoginFailures(req);
  const token = issueToken();
  const res = ok({ token });
  res.headers.set("Set-Cookie", cookieHeader(token));
  return res;
}
