import { clearCookieHeader } from "@/lib/server/auth";
import { ok } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const res = ok({ authenticated: false });
  res.headers.set("Set-Cookie", clearCookieHeader());
  return res;
}
