import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction, planFeatures } from "@/lib/billing";
import { planSchema } from "@/lib/plan-input";
import { normalizeAllowedSkins } from "@/lib/skins";

export const runtime = "nodejs";

const schema = planSchema.partial().extend({
  /** Also copy the new features onto every shop on this plan (replacing their exceptions). */
  applyToShops: z.boolean().optional(),
});

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const { applyToShops, ...body } = await parseBody(req, schema);
  const existing = await prisma.plan.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Plan not found", "NOT_FOUND");
  const plan = await prisma.plan.update({
    where: { id },
    data: { ...body, allowedSkins: body.allowedSkins ? normalizeAllowedSkins(body.allowedSkins) : undefined },
  });
  let applied = 0;
  if (applyToShops) {
    const shops = await prisma.shop.findMany({ where: { planId: id }, select: { id: true, customerSkin: true } });
    for (const s of shops) await prisma.shop.update({ where: { id: s.id }, data: planFeatures(plan, s.customerSkin) });
    applied = shops.length;
  }
  const what = body.isActive === false && existing.isActive ? "Archived" : body.isActive === true && !existing.isActive ? "Restored" : "Edited";
  await logAction(admin, "plan.edit", `${what} plan ${plan.name}${applied ? `, applied to ${applied} shop${applied === 1 ? "" : "s"}` : ""}`);
  return json({ ok: true, applied });
});
