import { handle, json } from "@/lib/http";
import { requireCustomer } from "@/lib/auth";
import { findActiveShop, upsertVerifiedCustomer } from "@/lib/customer-view";
import { currentPin } from "@/lib/counter-pin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

async function customerAt(ctx: Ctx) {
  const { slug } = await ctx.params;
  const session = await requireCustomer();
  const shop = await findActiveShop(slug);
  const customer = await upsertVerifiedCustomer(shop.id, session);
  return { shop, customer };
}

/** The PIN on show, if the customer asked for one in the last 5 minutes. */
export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { shop, customer } = await customerAt(ctx);
  return json(await currentPin(shop, customer.id), { headers: { "Cache-Control": "no-store" } });
});

/** "Get PIN": a new PIN for the counter (or the one still on show). */
export const POST = handle(async (_req: Request, ctx: Ctx) => {
  const { shop, customer } = await customerAt(ctx);
  return json(await currentPin(shop, customer.id, true), { headers: { "Cache-Control": "no-store" } });
});
