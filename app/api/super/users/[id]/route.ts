import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAction } from "@/lib/billing";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { sessionCutoff } from "@/lib/passwords";
import { redis } from "@/lib/redis";
import { nameSchema, phoneSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z
  .object({
    name: nameSchema,
    phone: phoneSchema,
    role: z.enum(["SUPER_ADMIN", "SHOP_OWNER", "STAFF"]),
    shopId: z.string().min(1).max(40).nullable(),
    isActive: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, schema);
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(404, "Person not found", "NOT_FOUND");

  const self = user.id === admin.userId;
  const role = body.role ?? user.role;
  const shopId = role === "SUPER_ADMIN" ? null : body.shopId !== undefined ? body.shopId : user.shopId;
  const isActive = body.isActive ?? user.isActive;

  if (self && (role !== user.role || !isActive)) {
    throw new HttpError(400, "You can't change your own role or disable yourself", "VALIDATION");
  }
  if (role !== "SUPER_ADMIN") {
    if (!shopId) throw new HttpError(400, "Choose the shop for this person", "VALIDATION");
    if (!(await prisma.shop.findUnique({ where: { id: shopId }, select: { id: true } }))) {
      throw new HttpError(404, "Shop not found", "NOT_FOUND");
    }
  }
  if (user.role === "SUPER_ADMIN" && user.isActive && (role !== "SUPER_ADMIN" || !isActive)) {
    const others = await prisma.user.count({ where: { role: "SUPER_ADMIN", isActive: true, id: { not: user.id } } });
    if (others === 0) throw new HttpError(400, "Keep at least one active super admin", "VALIDATION");
  }
  if (body.phone && body.phone !== user.phone) {
    if (await prisma.user.findUnique({ where: { phone: body.phone }, select: { id: true } })) {
      throw new HttpError(409, "This mobile number already has a login", "EXISTS");
    }
  }

  // Role, shop or access changes sign them out everywhere, so their next sign-in picks up the change.
  const accessChanged = role !== user.role || shopId !== user.shopId || (user.isActive && !isActive);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      name: body.name,
      phone: body.phone,
      role,
      shopId,
      isActive,
      sessionsValidAfter: accessChanged ? sessionCutoff() : undefined,
    },
  });
  if (!isActive || shopId !== user.shopId) {
    await prisma.pushSubscription.deleteMany({ where: { userId: user.id } });
  }
  if (body.phone && body.phone !== user.phone) {
    // Old phone's failed sign-in counter no longer applies.
    await redis.del(`rl:login:phone:${user.phone}`).catch(() => undefined);
  }
  const changes = [
    role !== user.role ? `role ${user.role.toLowerCase()} → ${role.toLowerCase()}` : "",
    isActive !== user.isActive ? (isActive ? "enabled" : "disabled") : "",
    shopId !== user.shopId ? "moved shop" : "",
    body.phone && body.phone !== user.phone ? "changed number" : "",
    body.name && body.name !== user.name ? "renamed" : "",
  ].filter(Boolean);
  if (changes.length) await logAction(admin, "user.edit", `${body.name ?? user.name}: ${changes.join(", ")}`, shopId ?? user.shopId);
  return json({ ok: true });
});
