import { json } from "@/lib/http";
import { clearAdminCookie } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  const res = json({ ok: true });
  clearAdminCookie(res);
  return res;
}
