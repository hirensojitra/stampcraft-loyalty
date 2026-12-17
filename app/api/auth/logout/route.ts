import { json } from "@/lib/http";
import { clearAdminCookie } from "@/lib/auth";

export const runtime = "nodejs";

// ?portal=admin signs out of the platform admin; anything else signs out of the shop counter.
// Each sign-out leaves the other portal's sign-in alone.
export async function POST(req: Request) {
  const portal = new URL(req.url).searchParams.get("portal") === "admin" ? "admin" : "shop";
  const res = json({ ok: true });
  clearAdminCookie(res, portal);
  return res;
}
