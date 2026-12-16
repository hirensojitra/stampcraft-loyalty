import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  await requireSuperAdmin();
  const body = await parseBody(req, z.object({ done: z.boolean() }));
  const note = await prisma.shopNote.findUnique({ where: { id } });
  if (!note) throw new HttpError(404, "Note not found", "NOT_FOUND");
  await prisma.shopNote.update({ where: { id }, data: { doneAt: body.done ? new Date() : null } });
  return json({ ok: true });
});

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  await requireSuperAdmin();
  await prisma.shopNote.deleteMany({ where: { id } });
  return json({ ok: true });
});
