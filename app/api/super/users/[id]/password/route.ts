import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAction } from "@/lib/billing";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin, setAdminCookie } from "@/lib/auth";
import { signAdminToken } from "@/lib/jwt";
import { generatePassword, sessionCutoff } from "@/lib/passwords";
import { redis } from "@/lib/redis";
import { passwordSchema } from "@/lib/validation";

export const runtime = "nodejs";

/** Empty or missing password: a temporary one is generated and returned once. */
const schema = z.object({ password: z.union([passwordSchema, z.literal("")]).optional() });

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, schema);
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(404, "Person not found", "NOT_FOUND");

  const generated = body.password ? null : generatePassword();
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(body.password || generated!, 12), sessionsValidAfter: sessionCutoff() },
  });
  // Clear the failed sign-in counter so they can sign in right away.
  await redis.del(`rl:login:phone:${user.phone}`).catch(() => undefined);

  await logAction(admin, "user.password", `Reset the password for ${user.name} (${user.role.toLowerCase().replace("_", " ")})`, user.shopId);
  const res = json({ ok: true, password: generated });
  if (user.id === admin.userId) {
    // Changing your own password ends your other sign-ins, not this one.
    setAdminCookie(res, "admin", await signAdminToken({ sub: user.id, role: user.role, shopId: user.shopId, name: user.name }));
  }
  return res;
});
