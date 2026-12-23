import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { stampByPin } from "@/lib/counter-pin";

export const runtime = "nodejs";

const schema = z
  .object({
    pin: z.string().regex(/^\d{4}$/, "Enter the 4-digit PIN"),
    /** The card(s) to stamp. One, unless the shop lets one bill stamp every ready card. */
    offerIds: z.array(z.string().min(1).max(40)).max(20).optional(),
    /** "cards": the cards given; "choose": the customer picks on their phone; "billOnly": no stamp, the bill counts. */
    mode: z.enum(["cards", "choose", "billOnly"]).optional(),
    /** Older screens send one card. */
    offerId: z.string().min(1).max(40).optional(),
    billAmount: z.number().int().min(1).max(10_000_000).nullable().optional(),
    key: z.string().min(8).max(64).nullable().optional(),
  })
  .refine((b) => (b.mode && b.mode !== "cards") || b.offerIds?.length || b.offerId, { message: "Choose a card" });

/** Gives the stamp(s) for a customer's PIN, lets them choose the card, or records the bill. */
export const POST = handle(async (req: Request) => {
  const user = await requireShopUser();
  const body = await parseBody(req, schema);
  return json(
    await stampByPin({
      shopId: user.shopId,
      userId: user.userId,
      role: user.role,
      pin: body.pin,
      mode: body.mode ?? "cards",
      offerIds: body.offerIds ?? (body.offerId ? [body.offerId] : []),
      billAmount: body.billAmount ?? null,
      key: body.key ?? null,
    }),
  );
});
