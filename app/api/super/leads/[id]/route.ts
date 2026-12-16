import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/billing";

export const runtime = "nodejs";

const schema = z
  .object({
    status: z.enum(["NEW", "CONTACTED", "DEMO", "WON", "LOST"]),
    followUpAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    note: z.string().trim().max(1000).nullable(),
  })
  .partial();

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, schema);
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw new HttpError(404, "Lead not found", "NOT_FOUND");
  await prisma.lead.update({
    where: { id },
    data: {
      status: body.status,
      note: body.note === undefined ? undefined : body.note || null,
      followUpAt: body.followUpAt === undefined ? undefined : body.followUpAt ? new Date(`${body.followUpAt}T09:00:00+05:30`) : null,
    },
  });
  if (body.status && body.status !== lead.status) {
    await logAction(admin, "lead.status", `Lead ${lead.shopName}: ${lead.status.toLowerCase()} → ${body.status.toLowerCase()}`, lead.shopId);
  }
  return json({ ok: true });
});

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const lead = await prisma.lead.findUnique({ where: { id } });
  if (!lead) throw new HttpError(404, "Lead not found", "NOT_FOUND");
  await prisma.lead.delete({ where: { id } });
  await logAction(admin, "lead.delete", `Deleted lead ${lead.shopName}`);
  return json({ ok: true });
});
