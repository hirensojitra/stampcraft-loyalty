import { errorResponse } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { channels, sseResponse } from "@/lib/realtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Live approval queue for the signed-in shop (shopId comes from the session only). */
export async function GET(req: Request) {
  try {
    const user = await requireShopUser();
    return sseResponse(req, channels.shop(user.shopId));
  } catch (err) {
    return errorResponse(err);
  }
}
