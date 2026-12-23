import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { slugSchema } from "@/lib/validation";
import { DEFAULT_SKIN, SKIN_IDS, normalizeAllowedSkins } from "@/lib/skins";
import { logAction, planFeatures } from "@/lib/billing";
import { superShopRows } from "@/lib/super-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WEEK = 7 * 24 * 3600 * 1000;

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  await requireSuperAdmin();
  const [row] = await superShopRows({ id });
  if (!row) throw new HttpError(404, "Shop not found", "NOT_FOUND");
  const since = new Date(Date.now() - 12 * WEEK);
  const [payments, notes, people, stamps, log, newCustomers] = await Promise.all([
    prisma.payment.findMany({ where: { shopId: id }, orderBy: { paidAt: "desc" } }),
    prisma.shopNote.findMany({ where: { shopId: id }, orderBy: [{ doneAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }] }),
    prisma.user.findMany({
      where: { shopId: id },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, phone: true, role: true, isActive: true, lastLoginAt: true },
    }),
    prisma.stampRequest.findMany({
      where: { shopId: id, type: "STAMP", status: "APPROVED", handledAt: { gte: since } },
      select: { handledAt: true },
    }),
    prisma.adminAction.findMany({ where: { shopId: id }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.customer.findMany({ where: { shopId: id, createdAt: { gte: since } }, select: { createdAt: true } }),
  ]);
  // Twelve weeks, oldest first; the last bucket ends now.
  const now = Date.now();
  const weeks = Array.from({ length: 12 }, (_, i) => ({ start: new Date(now - (12 - i) * WEEK).toISOString(), stamps: 0, customers: 0 }));
  const bucket = (d: Date) => Math.min(11, Math.max(0, 11 - Math.floor((now - d.getTime()) / WEEK)));
  for (const s of stamps) if (s.handledAt) weeks[bucket(s.handledAt)]!.stamps++;
  for (const c of newCustomers) weeks[bucket(c.createdAt)]!.customers++;
  return json({ shop: row, payments, notes, people, weeks, log });
});

const iso = z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/));

const schema = z
  .object({
    name: z.string().trim().min(2, "Shop name is too short").max(80),
    nameGu: z.string().trim().max(80).nullable(),
    slug: slugSchema,
    isActive: z.boolean(),
    waRewardAlertsAllowed: z.boolean(),
    waMonthlyLimit: z.number().int().min(0, "Limit cannot be negative").max(1_000_000).nullable(),
    /** Card styles the owner may choose from. Classic is always added. */
    allowedSkins: z.array(z.enum(SKIN_IDS)).max(SKIN_IDS.length),
    /** Applies the plan's features to the shop. null removes the plan and keeps the current features. */
    planId: z.string().min(1).max(40).nullable(),
    trialEndsAt: iso.nullable(),
    paidUntil: iso.nullable(),
    maxStaff: z.number().int().min(0).max(1000).nullable(),
    maxOffers: z.number().int().min(1).max(1000).nullable(),
    rewardImagesAllowed: z.boolean(),
    welcomeStampsAllowed: z.boolean(),
    standeeProAllowed: z.boolean(),
    scratchAllowed: z.boolean(),
    menuAllowed: z.boolean(),
    luckyDrawAllowed: z.boolean(),
    categoryId: z.string().min(1, "Choose a business category").max(40),
  })
  .partial();

/** A date-only value means the end of that day in India. */
function toDate(v: string | null | undefined) {
  if (v === undefined) return undefined;
  if (v === null) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T23:59:59+05:30`) : new Date(v);
}

const LABEL: Record<string, string> = {
  name: "name",
  nameGu: "Gujarati name",
  slug: "link",
  waRewardAlertsAllowed: "reward alerts",
  waMonthlyLimit: "WhatsApp limit",
  allowedSkins: "card styles",
  trialEndsAt: "trial end",
  paidUntil: "paid-until date",
  maxStaff: "staff limit",
  maxOffers: "offer limit",
  rewardImagesAllowed: "reward photos",
  welcomeStampsAllowed: "welcome stamps",
  standeeProAllowed: "premium standees",
  scratchAllowed: "scratch cards",
  menuAllowed: "digital menu",
  luckyDrawAllowed: "lucky draws",
  categoryId: "category",
};

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, schema);
  const shop = await prisma.shop.findUnique({ where: { id }, include: { plan: { select: { name: true } } } });
  if (!shop) throw new HttpError(404, "Shop not found", "NOT_FOUND");
  if (body.slug && body.slug !== shop.slug) {
    if (await prisma.shop.findUnique({ where: { slug: body.slug }, select: { id: true } })) {
      throw new HttpError(409, "That shop link is already taken", "EXISTS");
    }
  }
  const plan = body.planId ? await prisma.plan.findUnique({ where: { id: body.planId } }) : null;
  if (body.planId && !plan) throw new HttpError(404, "Plan not found", "NOT_FOUND");
  if (body.categoryId && body.categoryId !== shop.categoryId) {
    const category = await prisma.businessCategory.findUnique({ where: { id: body.categoryId } });
    if (!category || !category.isActive) throw new HttpError(400, "Choose a business category", "VALIDATION");
  }

  // Plan first, then any per-shop changes sent with it win.
  if (plan) await prisma.shop.update({ where: { id }, data: planFeatures(plan, shop.customerSkin) });
  else if (body.planId === null && shop.planId) await prisma.shop.update({ where: { id }, data: { planId: null } });

  const current = plan ? await prisma.shop.findUniqueOrThrow({ where: { id } }) : shop;
  const allowedSkins = body.allowedSkins ? normalizeAllowedSkins(body.allowedSkins) : undefined;
  // Taking away the style a shop is using puts its customers back on Classic.
  const customerSkin = allowedSkins && !allowedSkins.includes(current.customerSkin as never) ? DEFAULT_SKIN : undefined;
  await prisma.shop.update({
    where: { id },
    data: {
      allowedSkins,
      customerSkin,
      name: body.name,
      nameGu: body.nameGu === undefined ? undefined : body.nameGu || null,
      slug: body.slug,
      isActive: body.isActive,
      waRewardAlertsAllowed: body.waRewardAlertsAllowed,
      waMonthlyLimit: body.waMonthlyLimit,
      trialEndsAt: toDate(body.trialEndsAt),
      paidUntil: toDate(body.paidUntil),
      maxStaff: body.maxStaff,
      maxOffers: body.maxOffers,
      rewardImagesAllowed: body.rewardImagesAllowed,
      welcomeStampsAllowed: body.welcomeStampsAllowed,
      standeeProAllowed: body.standeeProAllowed,
      scratchAllowed: body.scratchAllowed,
      menuAllowed: body.menuAllowed,
      luckyDrawAllowed: body.luckyDrawAllowed,
      categoryId: body.categoryId,
    },
  });

  const parts: string[] = [];
  if (plan) parts.push(`plan ${shop.plan?.name ?? "none"} → ${plan.name}`);
  if (body.planId === null && shop.planId) parts.push(`removed plan ${shop.plan?.name ?? ""}`.trim());
  if (body.isActive !== undefined && body.isActive !== shop.isActive) parts.push(body.isActive ? "made live" : "paused");
  const changed = Object.keys(body).filter((k) => k in LABEL).map((k) => LABEL[k]!);
  if (changed.length) parts.push(`changed ${changed.join(", ")}`);
  if (parts.length) {
    const action = plan || body.planId === null ? "shop.plan" : body.isActive !== undefined && changed.length === 0 ? "shop.status" : "shop.edit";
    await logAction(admin, action, `${body.name ?? shop.name}: ${parts.join("; ")}`, id);
  }
  return json({ ok: true });
});
