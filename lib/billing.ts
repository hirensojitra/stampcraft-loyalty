import "server-only";
import type { Plan, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { DEFAULT_SKIN, normalizeAllowedSkins } from "./skins";
import { subscriptionState, type BillingRules, type SetupStep, type SubscriptionState } from "./billing-shared";
import type { SessionUser } from "./auth";

export async function platformSettings() {
  return (
    (await prisma.platformSettings.findUnique({ where: { id: "default" } })) ??
    (await prisma.platformSettings.upsert({ where: { id: "default" }, create: { id: "default" }, update: {} }))
  );
}

export async function billingRules(): Promise<BillingRules> {
  const s = await platformSettings();
  return { graceDays: s.graceDays, renewalNoticeDays: s.renewalNoticeDays, lockAfterGrace: s.lockAfterGrace };
}

export async function shopSubscription(shopId: string): Promise<SubscriptionState & { planName: string | null }> {
  const [shop, rules] = await Promise.all([
    prisma.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { planId: true, trialEndsAt: true, paidUntil: true, plan: { select: { name: true } } },
    }),
    billingRules(),
  ]);
  return { ...subscriptionState(shop, rules), planName: shop.plan?.name ?? null };
}

/**
 * Settings changes stop once a shop is past its grace period (when the platform locks then).
 * The counter, undo and customers' cards never call this, so they keep working.
 */
export async function assertCanEdit(shopId: string) {
  const sub = await shopSubscription(shopId);
  if (sub.locked) {
    throw new HttpError(402, "Your plan has expired. Renew to change settings. The counter and customer cards still work.", "PLAN_EXPIRED");
  }
}

/** What this shop's plan lets the owner use. */
export async function shopLimits(shopId: string) {
  return prisma.shop.findUniqueOrThrow({
    where: { id: shopId },
    select: { maxStaff: true, maxOffers: true, rewardImagesAllowed: true, welcomeStampsAllowed: true },
  });
}

/** Copies a plan's features onto the shop. Each can be changed for this shop afterwards. */
export function planFeatures(plan: Plan, currentSkin: string): Prisma.ShopUpdateInput {
  const allowedSkins = normalizeAllowedSkins(plan.allowedSkins);
  return {
    plan: { connect: { id: plan.id } },
    allowedSkins,
    customerSkin: allowedSkins.includes(currentSkin as never) ? undefined : DEFAULT_SKIN,
    waRewardAlertsAllowed: plan.rewardAlerts,
    waMonthlyLimit: plan.waMonthlyLimit,
    maxStaff: plan.maxStaff,
    maxOffers: plan.maxOffers,
    rewardImagesAllowed: plan.rewardImages,
    welcomeStampsAllowed: plan.welcomeStamps,
    scratchAllowed: plan.scratchCard,
    menuAllowed: plan.digitalMenu,
    luckyDrawAllowed: plan.luckyDraw,
    standeeProAllowed: plan.standeePro,
  };
}

/** Paid-until follows the latest period of the payments that still count. */
export async function recomputePaidUntil(shopId: string) {
  const latest = await prisma.payment.findFirst({
    where: { shopId, voidedAt: null },
    orderBy: { periodEnd: "desc" },
    select: { periodEnd: true },
  });
  await prisma.shop.update({ where: { id: shopId }, data: { paidUntil: latest?.periodEnd ?? null } });
}

export async function logAction(actor: SessionUser, action: string, summary: string, shopId?: string | null) {
  await prisma.adminAction
    .create({ data: { actorId: actor.userId, actorName: actor.name, action, summary, shopId: shopId ?? null } })
    .catch((err) => console.error("[audit] could not record", action, err));
}

/** Setup checklist for each shop, in one round of queries. */
export async function setupChecklists(shopIds: string[]): Promise<Map<string, SetupStep[]>> {
  const out = new Map<string, SetupStep[]>();
  if (!shopIds.length) return out;
  const [shops, offers, rewards, stamps, redeems] = await Promise.all([
    prisma.shop.findMany({ where: { id: { in: shopIds } }, select: { id: true, logoUrl: true, standeePrintedAt: true } }),
    prisma.offer.groupBy({ by: ["shopId"], where: { shopId: { in: shopIds }, isActive: true }, _count: { _all: true } }),
    prisma.offerReward.groupBy({
      by: ["shopId"],
      where: { shopId: { in: shopIds }, offer: { isActive: true } },
      _count: { _all: true, imageUrl: true },
    }),
    prisma.stampRequest.groupBy({
      by: ["shopId"],
      where: { shopId: { in: shopIds }, type: "STAMP", status: "APPROVED" },
      _count: { _all: true },
    }),
    prisma.win.groupBy({
      by: ["shopId"],
      where: { shopId: { in: shopIds }, status: "REDEEMED" },
      _count: { _all: true },
    }),
  ]);
  const has = (rows: { shopId: string; _count: { _all: number } }[], id: string) => rows.some((r) => r.shopId === id && r._count._all > 0);
  for (const s of shops) {
    const r = rewards.find((x) => x.shopId === s.id);
    out.set(s.id, [
      { key: "logo", done: !!s.logoUrl },
      { key: "offer", done: has(offers, s.id) },
      { key: "rewardImages", done: !!r && r._count._all > 0 && r._count.imageUrl === r._count._all },
      { key: "standee", done: !!s.standeePrintedAt },
      { key: "firstStamp", done: has(stamps, s.id) },
      { key: "firstReward", done: has(redeems, s.id) },
    ]);
  }
  return out;
}

export interface ShopHealth {
  lastStampAt: string | null;
  stamps14d: number;
  stampsPrev14d: number;
  atRisk: boolean;
  reason: string | null;
}

/** Activity per shop: last stamp, the last two weeks against the two before, and an at-risk flag. */
export async function shopHealth(shops: { id: string; createdAt: Date; isActive: boolean }[]): Promise<Map<string, ShopHealth>> {
  const out = new Map<string, ShopHealth>();
  if (!shops.length) return out;
  const ids = shops.map((s) => s.id);
  const now = Date.now();
  const d14 = new Date(now - 14 * 24 * 3600 * 1000);
  const d28 = new Date(now - 28 * 24 * 3600 * 1000);
  const [last, recent, prev] = await Promise.all([
    prisma.stampRequest.groupBy({
      by: ["shopId"],
      where: { shopId: { in: ids }, type: "STAMP", status: "APPROVED" },
      _max: { handledAt: true },
    }),
    prisma.stampRequest.groupBy({
      by: ["shopId"],
      where: { shopId: { in: ids }, type: "STAMP", status: "APPROVED", handledAt: { gte: d14 } },
      _count: { _all: true },
    }),
    prisma.stampRequest.groupBy({
      by: ["shopId"],
      where: { shopId: { in: ids }, type: "STAMP", status: "APPROVED", handledAt: { gte: d28, lt: d14 } },
      _count: { _all: true },
    }),
  ]);
  for (const s of shops) {
    const lastAt = last.find((r) => r.shopId === s.id)?._max.handledAt ?? null;
    const a = recent.find((r) => r.shopId === s.id)?._count._all ?? 0;
    const b = prev.find((r) => r.shopId === s.id)?._count._all ?? 0;
    const oldEnough = s.createdAt.getTime() < d14.getTime();
    let reason: string | null = null;
    if (s.isActive && oldEnough && a === 0) reason = lastAt ? "No stamps for 14 days" : "No stamps yet";
    else if (s.isActive && b >= 10 && a < b / 2) reason = `Stamps down ${Math.round((1 - a / b) * 100)}%`;
    out.set(s.id, { lastStampAt: lastAt?.toISOString() ?? null, stamps14d: a, stampsPrev14d: b, atRisk: !!reason, reason });
  }
  return out;
}
