import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { assertPhoneStampAllowed } from "@/lib/give-stamps";
import { planVisit, runVisit, settleChoicesNow } from "@/lib/visits";

export const runtime = "nodejs";

const schema = z.object({
  /** The card(s) to stamp. One, unless the shop lets one bill stamp every ready card. */
  offerIds: z.array(z.string().min(1).max(40)).max(20),
  /** "cards": the cards given; "choose": the customer picks on their phone later; "billOnly": no stamp, the bill counts. */
  mode: z.enum(["cards", "choose", "billOnly"]).optional(),
  billAmount: z.number().int().min(1).max(10_000_000).nullable().optional(),
  key: z.string().min(8).max(64).nullable().optional(),
  /** Owner only: skip the wait and bill rules, with a reason. */
  overrideReason: z.string().trim().max(200).nullable().optional(),
});

/** Stamp by mobile number, for a customer who came without their phone. Same rules as the PIN. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireShopUser();
  await assertPhoneStampAllowed(user);
  const body = await parseBody(req, schema);
  const customer = await prisma.customer.findFirst({ where: { id, shopId: user.shopId }, select: { name: true } });
  if (!customer) throw new HttpError(404, "Customer not found", "NOT_FOUND");
  const args = {
    shopId: user.shopId,
    userId: user.userId,
    role: user.role,
    customerId: id,
    mode: body.mode ?? ("cards" as const),
    offerIds: body.offerIds,
    billAmount: body.billAmount ?? null,
    method: "PHONE" as const,
    key: body.key ?? null,
    overrideReason: body.overrideReason ?? null,
  };
  await settleChoicesNow(id);
  return json(await runVisit(args, await planVisit(args), customer.name));
});
