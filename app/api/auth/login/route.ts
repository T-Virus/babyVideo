import {
  clearLoginFailures,
  cookieHeader,
  issueToken,
  loginThrottled,
  recordLoginFailure,
  verifyPin,
} from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (loginThrottled(req)) return fail("尝试次数过多，请 1 分钟后再试", 429);
  const body = await readJson(req);
  if (!body || !verifyPin(body.pin)) {
    recordLoginFailure(req);
    return fail("家长 PIN 不正确", 401);
  }
  clearLoginFailures(req);
  const token = issueToken();
  const res = ok({ token });
  res.headers.set("Set-Cookie", cookieHeader(token));
  return res;
}
