import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { requireCustomer, setCustomerCookie } from "@/lib/auth";
import { createCustomer } from "@/lib/new-customer";
import { signCustomerToken } from "@/lib/jwt";
import { buildCustomerView, findActiveShop } from "@/lib/customer-view";
import { nameSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z.object({ name: nameSchema });

/** A verified customer new to this shop tells us their name; this creates their record. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const { slug } = await ctx.params;
  const session = await requireCustomer();
  const { name } = await parseBody(req, schema);
  const shop = await findActiveShop(slug);

  await createCustomer(shop.id, { name, phone: session.phone, waVerified: true });

  const next = { phone: session.phone, name };
  const res = json(await buildCustomerView(slug, next));
  setCustomerCookie(res, await signCustomerToken(next));
  return res;
});
