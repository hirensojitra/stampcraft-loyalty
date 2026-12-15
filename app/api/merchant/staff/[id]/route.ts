import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { sessionCutoff } from "@/lib/passwords";
import { nameSchema, passwordSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z
  .object({ name: nameSchema, isActive: z.boolean(), password: passwordSchema })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const owner = await requireOwner();
  const body = await parseBody(req, schema);

  const member = await prisma.user.findFirst({ where: { id, shopId: owner.shopId } });
  if (!member) throw new HttpError(404, "Staff member not found", "NOT_FOUND");
  if (member.role !== "STAFF") throw new HttpError(403, "Only staff accounts can be changed here", "FORBIDDEN");

  await prisma.user.update({
    where: { id: member.id },
    data: {
      name: body.name,
      isActive: body.isActive,
      passwordHash: body.password ? await bcrypt.hash(body.password, 12) : undefined,
      // A new password or disabling signs them out on every device.
      sessionsValidAfter: body.password || body.isActive === false ? sessionCutoff() : undefined,
    },
  });
  if (body.isActive === false) {
    await prisma.pushSubscription.deleteMany({ where: { userId: member.id } });
  }
  return json({ ok: true });
});
