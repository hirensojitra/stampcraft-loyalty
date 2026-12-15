import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, clientIp, handle, json, parseBody } from "@/lib/http";
import { rateLimit } from "@/lib/redis";
import { setAdminCookie } from "@/lib/auth";
import { signAdminToken } from "@/lib/jwt";
import { phoneSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z.object({ phone: phoneSchema, password: z.string().min(1).max(100) });

const HOME_BY_ROLE = { SUPER_ADMIN: "/super-admin", SHOP_OWNER: "/admin", STAFF: "/admin" } as const;

export const POST = handle(async (req: Request) => {
  const { phone, password } = await parseBody(req, schema);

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
  if (!user || !valid) throw new HttpError(401, "Phone number or password is incorrect", "BAD_CREDENTIALS");
  if (!user.isActive) throw new HttpError(403, "This account has been disabled", "DISABLED");
  if (user.role !== "SUPER_ADMIN" && !user.shop?.isActive) {
    throw new HttpError(403, "This shop is currently disabled", "SHOP_INACTIVE");
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const token = await signAdminToken({ sub: user.id, role: user.role, shopId: user.shopId, name: user.name });
  const res = json({ ok: true, role: user.role, redirect: HOME_BY_ROLE[user.role] });
  setAdminCookie(res, token);
  return res;
});
