import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";

const schema = z
  .object({
    isActive: z.boolean(),
    waRewardAlertsAllowed: z.boolean(),
    waMonthlyLimit: z.number().int().min(0, "Limit cannot be negative").max(1_000_000).nullable(),
  })
  .partial();

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  await requireSuperAdmin();
  const body = await parseBody(req, schema);
  const shop = await prisma.shop.findUnique({ where: { id } });
  if (!shop) throw new HttpError(404, "Shop not found", "NOT_FOUND");
  await prisma.shop.update({
    where: { id },
    data: { isActive: body.isActive, waRewardAlertsAllowed: body.waRewardAlertsAllowed, waMonthlyLimit: body.waMonthlyLimit },
  });
  return json({ ok: true });
});
