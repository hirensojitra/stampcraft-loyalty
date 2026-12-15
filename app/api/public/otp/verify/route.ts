import { z } from "zod";
import { handle, json, parseBody } from "@/lib/http";
import { setCustomerCookie } from "@/lib/auth";
import { signCustomerToken } from "@/lib/jwt";
import { buildCustomerView, findActiveShop, upsertVerifiedCustomer } from "@/lib/customer-view";
import { verifyOtp } from "@/lib/otp";
import { nameSchema, phoneSchema, slugSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z.object({
  slug: slugSchema,
  name: nameSchema,
  phone: phoneSchema,
  otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export const POST = handle(async (req: Request) => {
  const { slug, name, phone, otp } = await parseBody(req, schema);
  const shop = await findActiveShop(slug);

  await verifyOtp(phone, otp);

  const session = { phone, name };
  await upsertVerifiedCustomer(shop.id, session, true);
  const token = await signCustomerToken(session);
  const view = await buildCustomerView(slug, session);

  const res = json(view);
  setCustomerCookie(res, token);
  return res;
});
