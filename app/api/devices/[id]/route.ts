import { requireAdmin } from "@/lib/server/auth";
import { fail, ok } from "@/lib/server/api";
import { unpairDevice } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(req: Request, { params }: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await params;
  return unpairDevice(id) ? ok({ id }) : fail("设备不存在", 404);
}
