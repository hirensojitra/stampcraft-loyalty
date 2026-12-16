import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { lookupPin } from "@/lib/counter-pin";

export const runtime = "nodejs";

const schema = z.object({ pin: z.string().regex(/^\d{4}$/, "Enter the 4-digit PIN") });

/** Staff typed a customer's PIN: show who it is and which cards can take a stamp. */
export const POST = handle(async (req: Request) => {
  const user = await requireShopUser();
  const body = await parseBody(req, schema);
  return json(await lookupPin({ shopId: user.shopId, userId: user.userId, pin: body.pin }));
});
