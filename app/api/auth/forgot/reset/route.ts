import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAction } from "@/lib/billing";
import { HttpError, clientIp, handle, json, parseBody } from "@/lib/http";
import { redis, rateLimit } from "@/lib/redis";
import { setAdminCookie } from "@/lib/auth";
import { PORTAL_HOME, signAdminToken } from "@/lib/jwt";
import { verifyOtp } from "@/lib/otp";
import { sessionCutoff } from "@/lib/passwords";
import { SELF_RESET_ROLES } from "@/lib/password-reset";
import { passwordSchema, phoneSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z.object({
  phone: phoneSchema,
  portal: z.enum(["shop", "admin"]),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
  password: passwordSchema,
});

/**
 * Step 2 of "Forgot password": checks the WhatsApp code, saves the new password, signs the
 * person out everywhere else and signs them in here.
 */
export const POST = handle(async (req: Request) => {
  const { phone, portal, code, password } = await parseBody(req, schema);

  const blocked = await rateLimit(`pwd:reset:ip:${clientIp(req)}`, 20, 3600);
  if (blocked) throw new HttpError(429, "Too many attempts. Please wait a bit.", "RATE_LIMIT", { retryAfter: blocked });

  // Check the account before the code, so a try on the wrong login page doesn't use the code up.
  // A number that can't reset here gets the same answer as an expired code.
  const user = await prisma.user.findUnique({ where: { phone }, include: { shop: { select: { isActive: true } } } });
  if (!user || !user.isActive || !SELF_RESET_ROLES[portal].includes(user.role) || (user.role !== "SUPER_ADMIN" && !user.shop?.isActive)) {
    throw new HttpError(400, "This code has expired. Request a new one.", "OTP_EXPIRED");
  }
  await verifyOtp(phone, code, "pwd");

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(password, 12), sessionsValidAfter: sessionCutoff(), lastLoginAt: new Date() },
  });
  await redis.del(`rl:login:phone:${phone}`).catch(() => undefined);
  await logAction({ userId: user.id, role: user.role, shopId: user.shopId, name: user.name }, "user.password", `${user.name} reset their own password with a WhatsApp code`, user.shopId);

  const token = await signAdminToken({ sub: user.id, role: user.role, shopId: user.shopId, name: user.name });
  const res = json({ ok: true, redirect: PORTAL_HOME[portal] });
  setAdminCookie(res, portal, token);
  return res;
});
