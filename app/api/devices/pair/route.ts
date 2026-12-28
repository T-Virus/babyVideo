import { isAdmin, verifyKey } from "@/lib/server/auth";
import { fail, ok, readJson } from "@/lib/server/api";
import { pairDevice } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 后台签发专属设备凭证：原生端保存 deviceToken 后，请求带 X-Device-Token 即可拥有独立限额
export async function POST(req: Request) {
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");

  const keyInBody = body.key ?? body.adminKey;
  if (!isAdmin(req) && !verifyKey(keyInBody)) {
    return fail("需要后台授权密钥", 401);
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  const paired = pairDevice(label || "家庭设备");
  return ok({ ...paired, label: label || "家庭设备" }, 201);
}
