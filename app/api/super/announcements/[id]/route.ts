import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/billing";

export const runtime = "nodejs";

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, z.object({ isActive: z.boolean() }));
  const a = await prisma.announcement.findUnique({ where: { id } });
  if (!a) throw new HttpError(404, "Announcement not found", "NOT_FOUND");
  await prisma.announcement.update({ where: { id }, data: { isActive: body.isActive } });
  await logAction(admin, "announcement.edit", `${body.isActive ? "Showed" : "Hid"} announcement "${a.title}"`);
  return json({ ok: true });
});

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const a = await prisma.announcement.findUnique({ where: { id } });
  if (!a) throw new HttpError(404, "Announcement not found", "NOT_FOUND");
  await prisma.announcement.delete({ where: { id } });
  await logAction(admin, "announcement.delete", `Deleted announcement "${a.title}"`);
  return json({ ok: true });
});
