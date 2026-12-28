import { isAdmin, verifyKey } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import {
  clearParentCookieHeader,
  clearParentPin,
  clearParentPinFailures,
  issueParentToken,
  parentCookieHeader,
  parentPinConfigured,
  parentPinLockSec,
  parentPinThrottled,
  parentTokenOf,
  recordParentPinFailure,
  setParentPin,
  validatePin,
  verifyParentPin,
  verifyParentToken,
} from "@/lib/server/parent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unlocked(res: ReturnType<typeof ok>, token?: string) {
  if (token) res.headers.set("Set-Cookie", parentCookieHeader(token));
  return res;
}

export async function GET(req: Request) {
  return ok({
    configured: parentPinConfigured(),
    authenticated: verifyParentToken(parentTokenOf(req)),
    lockedSec: parentPinLockSec(req),
  });
}

export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");
  const action = typeof body.action === "string" ? body.action.trim() : "";
  // 后台授权密钥仅用于忘记密码重设与关闭门禁
  const hasAdmin = isAdmin(req) || verifyKey(body.adminKey);

  if (action === "logout") {
    const res = ok({ configured: parentPinConfigured(), authenticated: false });
    res.headers.set("Set-Cookie", clearParentCookieHeader());
    return res;
  }

  // 首次设置访问密码：在宝宝端家长中心直接设置，无需后台授权密钥
  if (action === "setup") {
    if (parentPinConfigured()) {
      return fail("已设置访问密码，请验证当前密码后修改", 400);
    }
    const pin = validatePin(body.pin);
    if (!pin) return fail("访问密码需为 6~32 位字符");
    setParentPin(pin);
    clearParentPinFailures(req);
    const token = issueParentToken();
    return unlocked(ok({ configured: true, authenticated: true, token }), token);
  }

  if (action === "verify") {
    if (!parentPinConfigured()) return fail("尚未设置访问密码，请先设置", 400);
    if (parentPinThrottled(req)) {
      return fail(`密码错误次数过多，请 ${parentPinLockSec(req)} 秒后重试`, 429);
    }
    if (!verifyParentPin(body.pin)) {
      recordParentPinFailure(req);
      const left = parentPinLockSec(req);
      return fail(
        left > 0 ? `密码错误，已锁定 ${left} 秒` : "访问密码不正确",
        401
      );
    }
    clearParentPinFailures(req);
    const token = issueParentToken();
    return unlocked(ok({ configured: true, authenticated: true, token }), token);
  }

  // 修改访问密码：需当前密码；忘记密码时允许后台授权密钥直接重设
  if (action === "change") {
    if (!parentPinConfigured()) return fail("尚未设置访问密码，请先设置", 400);
    if (!hasAdmin) {
      // 与 verify 共用限流，防止通过 change 绕过锁定暴力试探当前密码
      if (parentPinThrottled(req)) {
        return fail(`密码错误次数过多，请 ${parentPinLockSec(req)} 秒后重试`, 429);
      }
      if (!verifyParentPin(body.pin)) {
        recordParentPinFailure(req);
        const left = parentPinLockSec(req);
        return fail(
          left > 0 ? `密码错误，已锁定 ${left} 秒` : "当前访问密码不正确",
          401
        );
      }
    }
    const newPin = validatePin(body.newPin);
    if (!newPin) return fail("新访问密码需为 6~32 位字符");
    setParentPin(newPin);
    clearParentPinFailures(req);
    const token = issueParentToken();
    return unlocked(ok({ configured: true, authenticated: true, token }), token);
  }

  if (action === "disable") {
    if (!hasAdmin) return fail("关闭家长中心访问密码需要后台授权密钥", 401);
    clearParentPin();
    clearParentPinFailures(req);
    const res = ok({ configured: false, authenticated: false });
    res.headers.set("Set-Cookie", clearParentCookieHeader());
    return res;
  }

  return fail("不支持的操作");
}
