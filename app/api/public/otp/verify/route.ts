import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { setCustomerCookie } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { signCustomerToken } from "@/lib/jwt";
import { buildCustomerView, findActiveShop } from "@/lib/customer-view";
import { verifyOtp } from "@/lib/otp";
import { phoneSchema, slugSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z.object({
  slug: slugSchema,
  phone: phoneSchema,
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

/**
 * Checks the WhatsApp code and signs the customer in. A customer this shop already knows
 * keeps their name; a new one is asked for it next (view.needsName), so the page never
 * reveals whether a number is registered before the code is proven.
 */
export const POST = handle(async (req: Request) => {
  const { slug, phone, otp } = await parseBody(req, schema);
  const shop = await findActiveShop(slug);

  await verifyOtp(phone, otp);

  const existing = await prisma.customer.findUnique({ where: { shopId_phone: { shopId: shop.id, phone } } });
  if (existing) await prisma.customer.update({ where: { id: existing.id }, data: { waVerifiedAt: new Date() } });

  const session = { phone, name: existing?.name ?? "" };
  const token = await signCustomerToken(session);
  const view = await buildCustomerView(slug, session);

  const res = json(view);
  setCustomerCookie(res, token);
  return res;
});
