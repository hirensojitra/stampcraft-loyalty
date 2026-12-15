import { z } from "zod";
import { HttpError, clientIp, handle, json, parseBody } from "@/lib/http";
import { rateLimit } from "@/lib/redis";
import { findActiveShop } from "@/lib/customer-view";
import { issueOtp, revokeOtp, OTP_RESEND_SECONDS } from "@/lib/otp";
import { sendOtpMessage } from "@/lib/whatsapp";
import { langSchema, nameSchema, phoneSchema, slugSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z.object({
  slug: slugSchema,
  name: nameSchema,
  phone: phoneSchema,
  lang: langSchema,
});

export const POST = handle(async (req: Request) => {
  const { slug, phone, lang } = await parseBody(req, schema);
  const shop = await findActiveShop(slug);

  const blocked = await rateLimit(`otp:ip:${clientIp(req)}`, 20, 3600);
  if (blocked) throw new HttpError(429, "Too many attempts. Please wait a bit.", "RATE_LIMIT", { retryAfter: blocked });

  const otp = await issueOtp(phone);
  try {
    await sendOtpMessage(phone, otp, lang, shop.id);
  } catch (err) {
    await revokeOtp(phone);
    throw err;
  }

  return json({ ok: true, resendIn: OTP_RESEND_SECONDS });
});
