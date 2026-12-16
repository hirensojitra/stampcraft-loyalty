import { HttpError, handle, json } from "@/lib/http";
import { requireCustomer } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findActiveShop } from "@/lib/customer-view";
import { scratchCard } from "@/lib/scratch";

export const runtime = "nodejs";

/** The customer scratched a card: reveal what was on it. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ slug: string; id: string }> }) => {
  const { slug, id } = await ctx.params;
  const session = await requireCustomer();
  const shop = await findActiveShop(slug);
  const customer = await prisma.customer.findUnique({ where: { shopId_phone: { shopId: shop.id, phone: session.phone } } });
  if (!customer) throw new HttpError(404, "Scratch card not found", "NOT_FOUND");
  return json({ result: await scratchCard({ shop, customerId: customer.id, cardId: id }) });
});
