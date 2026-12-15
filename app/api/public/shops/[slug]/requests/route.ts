import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { requireCustomer } from "@/lib/auth";
import { buildCustomerView, findActiveShop, upsertVerifiedCustomer } from "@/lib/customer-view";
import { createCustomerRequest } from "@/lib/stamps";

export const runtime = "nodejs";

const schema = z.object({
  offerId: z.string().min(1).max(40),
  type: z.enum(["STAMP", "REDEEM"]),
  rewardId: z.string().min(1).max(40).nullable().optional(),
  coords: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(100_000).optional(),
    })
    .nullable()
    .optional(),
});

export const POST = handle(async (req: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const { slug } = await ctx.params;
  const session = await requireCustomer();
  const body = await parseBody(req, schema);
  const shop = await findActiveShop(slug);
  const customer = await upsertVerifiedCustomer(shop.id, session);

  const request = await createCustomerRequest({
    shop,
    customerId: customer.id,
    offerId: body.offerId,
    type: body.type,
    rewardId: body.rewardId ?? null,
    coords: body.coords ?? null,
  });

  const view = await buildCustomerView(slug, session);
  return json({ requestId: request.id, view }, { status: 201 });
});
