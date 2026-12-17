import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAction } from "@/lib/billing";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { rateLimit } from "@/lib/redis";
import { requireAdmin, setAdminCookie } from "@/lib/auth";
import { PORTAL_ROLES, signAdminToken } from "@/lib/jwt";
import { sessionCutoff } from "@/lib/passwords";
import { passwordSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z.object({
  portal: z.enum(["shop", "admin"]),
  current: z.string().min(1).max(100),
  password: passwordSchema,
});

/** Change your own password while signed in. Other devices are signed out; this one stays signed in. */
export const POST = handle(async (req: Request) => {
  const { portal, current, password } = await parseBody(req, schema);
  const me = await requireAdmin(PORTAL_ROLES[portal]);

  const blocked = await rateLimit(`pwchange:${me.userId}`, 10, 900);
  if (blocked) throw new HttpError(429, "Too many attempts. Please wait a few minutes.", "RATE_LIMIT", { retryAfter: blocked });

  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.userId }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(current, user.passwordHash))) {
    throw new HttpError(400, "Your current password is not correct", "WRONG_PASSWORD");
  }
  if (current === password) throw new HttpError(400, "Choose a password different from the current one", "SAME_PASSWORD");

  await prisma.user.update({
    where: { id: me.userId },
    data: { passwordHash: await bcrypt.hash(password, 12), sessionsValidAfter: sessionCutoff() },
  });
  await logAction(me, "user.password", `${me.name} changed their own password`, me.shopId);

  const res = json({ ok: true });
  setAdminCookie(res, portal, await signAdminToken({ sub: me.userId, role: me.role, shopId: me.shopId, name: me.name }));
  return res;
});
