import { isAdmin, verifyKey } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import {
  clearParentCookieHeader,
  clearParentPin,
  clearParentPinFailures,
  isParentAuthorized,
  issueParentToken,
  parentCookieHeader,
  parentPinConfigured,
  parentPinLockSec,
  parentPinThrottled,
  recordParentPinFailure,
  setParentPin,
  validatePin,
  verifyParentPin,
} from "@/lib/server/parent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return ok({
    configured: parentPinConfigured(),
    authenticated: isParentAuthorized(req),
    lockedSec: parentPinLockSec(req),
  });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const hasAdmin = isAdmin(req) || verifyKey(body.adminKey);

  if (action === "logout") {
    const res = ok({ configured: parentPinConfigured(), authenticated: false });
    res.headers.set("Set-Cookie", clearParentCookieHeader());
    return res;
  }

  if (action === "setup") {
    if (!hasAdmin) return fail("首次设置家长密码需要后台授权密钥", 401);
    const pin = validatePin(body.pin);
    if (!pin) return fail("家长密码需为 6~32 位字符");
    setParentPin(pin);
    clearParentPinFailures(req);
    const token = issueParentToken();
    const res = ok({ configured: true, authenticated: true, token });
    res.headers.set("Set-Cookie", parentCookieHeader(token));
    return res;
  }

  if (action === "verify") {
    if (!parentPinConfigured()) return fail("尚未设置家长密码，请先设置", 400);
    if (parentPinThrottled(req)) {
      return fail(`密码错误次数过多，请 ${parentPinLockSec(req)} 秒后重试`, 429);
    }
    if (!verifyParentPin(body.pin)) {
      recordParentPinFailure(req);
      const left = parentPinLockSec(req);
      return fail(
        left > 0 ? `密码错误，已锁定 ${left} 秒` : "家长密码不正确",
        401
      );
    }
    clearParentPinFailures(req);
    const token = issueParentToken();
    const res = ok({ configured: true, authenticated: true, token });
    res.headers.set("Set-Cookie", parentCookieHeader(token));
    return res;
  }

  if (action === "change") {
    if (!parentPinConfigured()) return fail("尚未设置家长密码", 400);
    if (!hasAdmin && !isParentAuthorized(req)) return fail("需要家长中心密码", 401);
    if (!hasAdmin && !verifyParentPin(body.pin)) {
      recordParentPinFailure(req);
      return fail("当前家长密码不正确", 401);
    }
    const newPin = validatePin(body.newPin);
    if (!newPin) return fail("新密码需为 6~32 位字符");
    setParentPin(newPin);
    clearParentPinFailures(req);
    const token = issueParentToken();
    const res = ok({ configured: true, authenticated: true, token });
    res.headers.set("Set-Cookie", parentCookieHeader(token));
    return res;
  }

  if (action === "disable") {
    if (!hasAdmin) return fail("关闭家长密码需要后台授权密钥", 401);
    clearParentPin();
    clearParentPinFailures(req);
    const res = ok({ configured: false, authenticated: true });
    res.headers.set("Set-Cookie", clearParentCookieHeader());
    return res;
  }

  return fail("不支持的操作");
}
