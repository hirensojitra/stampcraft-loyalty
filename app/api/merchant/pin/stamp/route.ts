import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { stampByPin } from "@/lib/counter-pin";

export const runtime = "nodejs";

const schema = z.object({
  pin: z.string().regex(/^\d{4}$/, "Enter the 4-digit PIN"),
  offerId: z.string().min(1).max(40),
  billAmount: z.number().int().min(1).max(10_000_000).nullable().optional(),
});

/** Gives the stamp for a customer's PIN. */
export const POST = handle(async (req: Request) => {
  const user = await requireShopUser();
  const body = await parseBody(req, schema);
  return json(await stampByPin({ shopId: user.shopId, userId: user.userId, pin: body.pin, offerId: body.offerId, billAmount: body.billAmount ?? null }));
});
