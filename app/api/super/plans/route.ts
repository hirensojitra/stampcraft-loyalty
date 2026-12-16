import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/billing";
import { planSchema } from "@/lib/plan-input";
import { normalizeAllowedSkins } from "@/lib/skins";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireSuperAdmin();
  const plans = await prisma.plan.findMany({
    orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { priceMonthly: "asc" }],
    include: { _count: { select: { shops: true } } },
  });
  return json({ plans: plans.map(({ _count, ...p }) => ({ ...p, shops: _count.shops })) });
});

export const POST = handle(async (req: Request) => {
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, planSchema);
  const plan = await prisma.plan.create({ data: { ...body, allowedSkins: normalizeAllowedSkins(body.allowedSkins) } });
  await logAction(admin, "plan.create", `Created plan ${plan.name} at ₹${plan.priceMonthly}/month`);
  return json({ id: plan.id }, { status: 201 });
});
