import { handle, json } from "@/lib/http";
import { requireCustomer } from "@/lib/auth";
import { findActiveShop, upsertVerifiedCustomer } from "@/lib/customer-view";
import { currentPin } from "@/lib/counter-pin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The customer's counter PIN, while one of their cards can take a stamp. */
export const GET = handle(async (_req: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const { slug } = await ctx.params;
  const session = await requireCustomer();
  const shop = await findActiveShop(slug);
  const customer = await upsertVerifiedCustomer(shop.id, session);
  return json(await currentPin(shop, customer.id), { headers: { "Cache-Control": "no-store" } });
});
