import { json } from "@/lib/http";
import { clearCustomerCookie } from "@/lib/auth";

export const runtime = "nodejs";

/** "Not you?" — forget the verified number on this device. */
export async function DELETE() {
  const res = json({ ok: true });
  clearCustomerCookie(res);
  return res;
}
