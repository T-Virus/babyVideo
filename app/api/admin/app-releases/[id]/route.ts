import { requireAdmin } from "@/lib/server/auth";
import { guardRequest } from "@/lib/server/ai-guard";
import { fail, ok, readJson } from "@/lib/server/api";
import {
  deleteAppRelease,
  findAppReleaseByVersion,
  getAppRelease,
  updateAppRelease,
} from "@/lib/server/db";
import { deleteAppPackageFile } from "@/lib/server/app-releases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function httpUrl(v: string, max = 2048): string | null {
  const s = v.trim().slice(0, max);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? s : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request, { params }: Ctx) {
  const blockedReq = guardRequest(req);
  if (blockedReq) return blockedReq;
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const rec = getAppRelease(id);
  if (!rec) return fail("发布记录不存在", 404);
  const { filePath: _filePath, ...rest } = rec;
  return ok(rest);
}

export async function PATCH(req: Request, { params }: Ctx) {
  const blockedReq = guardRequest(req);
  if (blockedReq) return blockedReq;
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const body = await readJson(req);
  if (!body) return fail("请求体必须为合法 JSON 对象");

  const patch: {
    versionName?: string;
    versionCode?: number;
    notes?: string;
    forceUpdate?: boolean;
    published?: boolean;
    storeUrl?: string;
  } = {};

  if (body.versionName !== undefined) {
    const v = typeof body.versionName === "string" ? body.versionName.trim() : "";
    if (!v || v.length > 32 || !/^[0-9A-Za-z][0-9A-Za-z._+-]*$/.test(v)) {
      return fail("版本名称（versionName）需为 1~32 位字母、数字或 . _ + -");
    }
    patch.versionName = v;
  }
  if (body.versionCode !== undefined) {
    const raw = typeof body.versionCode === "string" ? body.versionCode.trim() : body.versionCode;
    const code = Number(raw);
    if (
      raw === "" ||
      raw === null ||
      raw === undefined ||
      !Number.isInteger(code) ||
      code <= 0 ||
      code > 2_000_000_000
    ) {
      return fail("版本号（versionCode）必须为 1~2000000000 的整数，且需与安装包内版本号一致");
    }
    patch.versionCode = code;
  }
  if (body.notes !== undefined) {
    if (typeof body.notes !== "string") return fail("更新说明必须为文本");
    const notes = body.notes.replace(/\r\n?/g, "\n").trim();
    if (notes.length > 2000) return fail("更新说明不能超过 2000 字");
    patch.notes = notes;
  }
  if (body.forceUpdate !== undefined) {
    if (typeof body.forceUpdate !== "boolean") return fail("forceUpdate 必须为布尔值");
    patch.forceUpdate = body.forceUpdate;
  }
  if (body.published !== undefined) {
    if (typeof body.published !== "boolean") return fail("published 必须为布尔值");
    patch.published = body.published;
  }
  if (body.storeUrl !== undefined) {
    if (typeof body.storeUrl !== "string") return fail("应用市场链接必须为文本");
    const url = httpUrl(body.storeUrl);
    if (url === null) return fail("应用市场链接必须为 http(s) 地址");
    patch.storeUrl = url;
  }

  if (Object.keys(patch).length === 0) return fail("没有可更新的合法字段");
  const current = getAppRelease(id);
  if (!current) return fail("发布记录不存在", 404);
  if (patch.versionCode !== undefined) {
    const dup = findAppReleaseByVersion(current.platform, patch.versionCode);
    if (dup && dup.id !== id) {
      return fail("该平台已存在相同版本号（versionCode）的发布记录", 409);
    }
  }
  const next = updateAppRelease(id, patch);
  if (!next) return fail("发布记录不存在", 404);
  const { filePath: _filePath, ...rest } = next;
  return ok(rest);
}

// 原生端 / 简化客户端不支持 PATCH 时提供等价 POST 别名
export async function POST(req: Request, ctx: Ctx) {
  return PATCH(req, ctx);
}

export async function DELETE(req: Request, { params }: Ctx) {
  const blockedReq = guardRequest(req);
  if (blockedReq) return blockedReq;
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  const removed = deleteAppRelease(id);
  if (!removed) return fail("发布记录不存在", 404);
  if (removed.storage === "local" && removed.filePath) {
    deleteAppPackageFile(removed.filePath);
  }
  return ok({ id });
}
