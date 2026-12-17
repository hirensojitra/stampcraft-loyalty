import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, clientIp, handle, json, parseBody } from "@/lib/http";
import { rateLimit } from "@/lib/redis";
import { OTP_RESEND_SECONDS, issueOtp, revokeOtp } from "@/lib/otp";
import { SELF_RESET_ROLES } from "@/lib/password-reset";
import { sendOtpMessage } from "@/lib/whatsapp";
import { langSchema, phoneSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z.object({ phone: phoneSchema, portal: z.enum(["shop", "admin"]), lang: langSchema });

/**
 * Step 1 of "Forgot password": sends a WhatsApp code to an owner or super admin.
 * The answer is the same whether or not the number has an account (or is staff, or is
 * waiting out a resend limit), so this page cannot be used to find out who has an account.
 */
export const POST = handle(async (req: Request) => {
  const { phone, portal, lang } = await parseBody(req, schema);

  const blocked = await rateLimit(`pwd:ip:${clientIp(req)}`, 10, 3600);
  if (blocked) throw new HttpError(429, "Too many attempts. Please wait a bit.", "RATE_LIMIT", { retryAfter: blocked });

  const user = await prisma.user.findUnique({ where: { phone }, select: { role: true, isActive: true, shop: { select: { isActive: true } } } });
  const eligible =
    !!user && user.isActive && SELF_RESET_ROLES[portal].includes(user.role) && (user.role === "SUPER_ADMIN" || !!user.shop?.isActive);

  if (eligible) {
    let otp: string | null = null;
    try {
      otp = await issueOtp(phone, "pwd");
    } catch (err) {
      // Resend wait or hourly cap: stay quiet, the earlier code still works.
      if (!(err instanceof HttpError) || (err.code !== "OTP_COOLDOWN" && err.code !== "OTP_LIMIT")) throw err;
    }
    if (otp) {
      try {
        await sendOtpMessage(phone, otp, lang);
      } catch (err) {
        await revokeOtp(phone, "pwd");
        throw err;
      }
    }
  }

  return json({ ok: true, resendIn: OTP_RESEND_SECONDS });
});
