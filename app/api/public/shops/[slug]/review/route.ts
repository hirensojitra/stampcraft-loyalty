import { z } from "zod";
import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireCustomer } from "@/lib/auth";
import { findActiveShop } from "@/lib/customer-view";

export const runtime = "nodejs";

const schema = z.object({ event: z.enum(["asked", "clicked"]) });

/** Records that the review prompt was shown, or that the customer tapped through to Google. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const { slug } = await ctx.params;
  const session = await requireCustomer();
  const { event } = await parseBody(req, schema);
  const shop = await findActiveShop(slug);
  const now = new Date();
  await prisma.customer.updateMany({
    where: { shopId: shop.id, phone: session.phone },
    data: event === "asked" ? { reviewAskedAt: now } : { reviewAskedAt: now, reviewClickedAt: now },
  });
  return json({ ok: true });
});
