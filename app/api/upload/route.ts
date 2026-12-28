import { requireAdmin } from "@/lib/server/auth";
import { fail, ok } from "@/lib/server/api";
import { saveUpload, validateUpload } from "@/lib/server/upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("请使用 multipart/form-data 上传文件");
  }
  const kind = form.get("kind") === "cover" ? "cover" : "video";
  const file = form.get("file");
  if (!(file instanceof File)) return fail("缺少上传文件 file");

  const err = validateUpload(kind, file.name, file.type, file.size);
  if (err) return fail(err, 413);

  try {
    return ok(await saveUpload(kind, file), 201);
  } catch (e) {
    console.error("upload failed", e);
    return fail("保存文件失败", 500);
  }
}
