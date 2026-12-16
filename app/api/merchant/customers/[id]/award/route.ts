import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { manualAward } from "@/lib/stamps";

export const runtime = "nodejs";

const schema = z.object({
  offerId: z.string().min(1).max(40),
  // Rewards are handed over from Winners now; the counter only adds stamps.
  type: z.literal("STAMP"),
  rewardId: z.string().min(1).max(40).nullable().optional(),
  billAmount: z.number().int().min(0).max(10_000_000).nullable().optional(),
  note: z.string().trim().max(200).nullable().optional(),
});

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  const body = await parseBody(req, schema);
  const { card, requestId, wins, scratchCards } = await manualAward({
    shopId: user.shopId,
    userId: user.userId,
    customerId: id,
    offerId: body.offerId,
    type: body.type,
    rewardId: body.rewardId ?? null,
    billAmount: body.billAmount ?? null,
    note: body.note ?? null,
  });
  return json({ card, requestId, wins, scratchCards });
});
