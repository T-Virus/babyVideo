import { requireAdmin } from "@/lib/server/auth";
import { guardRequest } from "@/lib/server/ai-guard";
import { fail, ok } from "@/lib/server/api";
import { readApkVersionFromFile } from "@/lib/server/app-package";
import { MAX_APP_BYTES, validateAppFileName, validateAppSize } from "@/lib/server/app-releases";
import { isAppPlatform } from "@/lib/app-release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 上传前读取安装包真实版本号，供后台表单自动回填，避免手填版本与包不一致 */
export async function POST(req: Request) {
  const blockedReq = guardRequest(req);
  if (blockedReq) return blockedReq;
  const denied = requireAdmin(req);
  if (denied) return denied;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("安装包解析失败：请使用 multipart/form-data 上传安装包");
  }
  const platform = String(form.get("platform") || "");
  if (!isAppPlatform(platform)) return fail("platform 必须为 android 或 harmony");
  const file = form.get("file");
  if (!(file instanceof File)) return fail("请选择安装包文件");
  const nameErr = validateAppFileName(platform, file.name || "");
  if (nameErr) return fail(nameErr);
  const sizeErr = validateAppSize(file.size);
  if (sizeErr) return fail(sizeErr, file.size > MAX_APP_BYTES ? 413 : 400);

  if (platform !== "android") {
    return ok({ versionCode: null, versionName: null, detected: false });
  }
  const pkg = await readApkVersionFromFile(file);
  return ok({
    versionCode: pkg.versionCode,
    versionName: pkg.versionName,
    detected: pkg.versionCode !== null || pkg.versionName !== null,
  });
}
