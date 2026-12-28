import { isAdmin } from "@/lib/server/auth";
import { ok } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return ok({ authenticated: isAdmin(req) });
}
