import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, clientIp, handle, json, parseBody } from "@/lib/http";
import { rateLimit } from "@/lib/redis";
import { setAdminCookie } from "@/lib/auth";
import { PORTAL_HOME, PORTAL_ROLES, signAdminToken } from "@/lib/jwt";
import { phoneSchema } from "@/lib/validation";

export const runtime = "nodejs";

// portal: "shop" is the counter login (/login), "admin" the platform admin login (/super-admin/login).
const schema = z.object({
  phone: phoneSchema,
  password: z.string().min(1).max(100),
  portal: z.enum(["shop", "admin"]).default("shop"),
});

export const POST = handle(async (req: Request) => {
  const { phone, password, portal } = await parseBody(req, schema);

  const blockedIp = await rateLimit(`login:ip:${clientIp(req)}`, 30, 900);
  const blockedPhone = await rateLimit(`login:phone:${phone}`, 10, 900);
  if (blockedIp || blockedPhone) {
    throw new HttpError(429, "Too many sign-in attempts. Please wait a few minutes.", "RATE_LIMIT");
  }

  const user = await prisma.user.findUnique({
    where: { phone },
    include: { shop: { select: { isActive: true } } },
  });
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
  // An account from the other portal gets the same answer as a wrong password, so neither
  // login page reveals which numbers have an account on the other one.
  if (!user || !valid || !PORTAL_ROLES[portal].includes(user.role)) throw new HttpError(401, "Phone number or password is incorrect", "BAD_CREDENTIALS");
  if (!user.isActive) throw new HttpError(403, "This account has been disabled", "DISABLED");
  if (user.role !== "SUPER_ADMIN" && !user.shop?.isActive) {
    throw new HttpError(403, "This shop is currently disabled", "SHOP_INACTIVE");
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const token = await signAdminToken({ sub: user.id, role: user.role, shopId: user.shopId, name: user.name });
  const res = json({ ok: true, role: user.role, redirect: PORTAL_HOME[portal] });
  setAdminCookie(res, portal, token);
  return res;
});
