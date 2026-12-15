import { errorResponse } from "@/lib/http";
import { requireCustomer } from "@/lib/auth";
import { channels, sseResponse } from "@/lib/realtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Live updates for the signed-in customer (approve / decline / expire). */
export async function GET(req: Request) {
  try {
    const session = await requireCustomer();
    return sseResponse(req, channels.customer(session.phone));
  } catch (err) {
    return errorResponse(err);
  }
}
