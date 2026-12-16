import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAction } from "@/lib/billing";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { generatePassword } from "@/lib/passwords";
import { nameSchema, passwordSchema, phoneSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleSchema = z.enum(["SUPER_ADMIN", "SHOP_OWNER", "STAFF"]);

/** Every dashboard login: super admins, owners and staff. */
export const GET = handle(async () => {
  await requireSuperAdmin();
  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
      lastLoginAt: true,
      shop: { select: { id: true, name: true, slug: true } },
    },
  });
  return json({
    users: users.map((u) => ({
      ...u,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    })),
  });
});

const createSchema = z.object({
  name: nameSchema,
  phone: phoneSchema,
  role: roleSchema,
  shopId: z.string().min(1).max(40).nullable().optional(),
  /** Empty or missing: a temporary password is generated and returned once. */
  password: z.union([passwordSchema, z.literal("")]).optional(),
});

export const POST = handle(async (req: Request) => {
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, createSchema);
  const shopId = body.role === "SUPER_ADMIN" ? null : (body.shopId ?? null);
  if (body.role !== "SUPER_ADMIN") {
    if (!shopId) throw new HttpError(400, "Choose the shop for this person", "VALIDATION");
    if (!(await prisma.shop.findUnique({ where: { id: shopId }, select: { id: true } }))) {
      throw new HttpError(404, "Shop not found", "NOT_FOUND");
    }
  }
  if (await prisma.user.findUnique({ where: { phone: body.phone }, select: { id: true } })) {
    throw new HttpError(409, "This mobile number already has a login", "EXISTS");
  }

  const generated = body.password ? null : generatePassword();
  const user = await prisma.user.create({
    data: {
      name: body.name,
      phone: body.phone,
      role: body.role,
      shopId,
      passwordHash: await bcrypt.hash(body.password || generated!, 12),
    },
  });
  await logAction(admin, "user.create", `Added ${user.name} as ${user.role.toLowerCase().replace("_", " ")}`, shopId);
  return json({ id: user.id, password: generated }, { status: 201 });
});
