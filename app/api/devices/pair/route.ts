import {
  clearLoginFailures,
  isAdmin,
  loginThrottled,
  recordLoginFailure,
  verifyPin,
} from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import { pairDevice } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 家长签发专属设备凭证：原生端保存 deviceToken 后，请求带 X-Device-Token 即可拥有独立限额
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");

  if (body.pin !== undefined) {
    if (loginThrottled(req)) return fail("尝试次数过多，请 1 分钟后再试", 429);
    if (!verifyPin(body.pin)) {
      recordLoginFailure(req);
      return fail("家长 PIN 不正确", 401);
    }
    clearLoginFailures(req);
  } else if (!isAdmin(req)) {
    return fail("需要家长验证，请输入家长 PIN", 401);
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  const paired = pairDevice(label || "家庭设备");
  return ok({ ...paired, label: label || "家庭设备" }, 201);
}
