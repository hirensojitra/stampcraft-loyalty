import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { requireCustomer } from "@/lib/auth";
import { findActiveShop, upsertVerifiedCustomer } from "@/lib/customer-view";
import { chooseCard } from "@/lib/visits";

export const runtime = "nodejs";

const schema = z.object({ offerId: z.string().min(1).max(40) });

/** The customer picks the card for the stamp from their last visit. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ slug: string; id: string }> }) => {
  const { slug, id } = await ctx.params;
  const session = await requireCustomer();
  const shop = await findActiveShop(slug);
  const customer = await upsertVerifiedCustomer(shop.id, session);
  const body = await parseBody(req, schema);
  const result = await chooseCard({ customerId: customer.id, visitId: id, offerId: body.offerId });
  return json({ card: result.card, wins: result.wins, scratchCards: result.scratchCards });
});
