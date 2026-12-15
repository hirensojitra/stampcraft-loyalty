import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { nameSchema, passwordSchema, phoneSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireOwner();
  const staff = await prisma.user.findMany({
    where: { shopId: user.shopId },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, phone: true, role: true, isActive: true, createdAt: true },
  });
  return json({
    currentUserId: user.userId,
    staff: staff.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })),
  });
});

const createSchema = z.object({ name: nameSchema, phone: phoneSchema, password: passwordSchema });

export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const { name, phone, password } = await parseBody(req, createSchema);
  const taken = await prisma.user.findUnique({ where: { phone } });
  if (taken) throw new HttpError(409, "This phone number already has an account", "EXISTS");
  const created = await prisma.user.create({
    data: { name, phone, role: "STAFF", shopId: user.shopId, passwordHash: await bcrypt.hash(password, 12) },
  });
  return json({ id: created.id }, { status: 201 });
});
