import { requireAdmin } from "@/lib/server/auth";
import { ok } from "@/lib/server/api";
import { listDevices } from "@/lib/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  return ok({ devices: listDevices() });
}
