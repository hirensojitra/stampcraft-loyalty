import "server-only";
import { prisma } from "./db";
import { billingRules, platformSettings, setupChecklists, shopHealth, type ShopHealth } from "./billing";
import { subscriptionState, type SetupStep, type SubscriptionState } from "./billing-shared";
import { startOfMonthInTz } from "./time";
import { effectiveSkin, normalizeAllowedSkins, type SkinId } from "./skins";

export interface SuperShopRow {
  id: string;
  slug: string;
  name: string;
  nameGu: string | null;
  tagline: string | null;
  themeAccent: string;
  isActive: boolean;
  allowedSkins: SkinId[];
  customerSkin: SkinId;
  createdAt: string;
  owner: { id: string; name: string; phone: string } | null;
  customers: number;
  offers: number;
  stamps30d: number;
  rewardsRedeemed: number;
  plan: { id: string; name: string; priceMonthly: number; priceYearly: number | null } | null;
  trialEndsAt: string | null;
  paidUntil: string | null;
  subscription: SubscriptionState;
  limits: {
    maxStaff: number | null;
    maxOffers: number | null;
    rewardImages: boolean;
    welcomeStamps: boolean;
    standeePro: boolean;
    scratchCard: boolean;
    digitalMenu: boolean;
    luckyDraw: boolean;
  };
  category: { id: string; name: string; icon: string | null } | null;
  /** What the owner has switched on for customers (and the plan allows). */
  modules: { stamp: boolean; scratch: boolean; menu: boolean; luckyDraw: boolean };
  setup: SetupStep[];
  health: ShopHealth;
  whatsapp: {
    rewardAlertsAllowed: boolean;
    rewardAlertsEnabled: boolean;
    monthlyLimit: number | null;
    otpThisMonth: number;
    rewardThisMonth: number;
    /** Real messages only (not test mode), priced with the platform's cost per message. */
    costThisMonth: number;
  };
}

export async function superShopRows(where: { id?: string } = {}): Promise<SuperShopRow[]> {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const shops = await prisma.shop.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      plan: { select: { id: true, name: true, priceMonthly: true, priceYearly: true } },
      category: { select: { id: true, name: true, icon: true } },
      users: { where: { role: "SHOP_OWNER" }, select: { id: true, name: true, phone: true }, orderBy: { createdAt: "asc" }, take: 1 },
      _count: { select: { customers: true, offers: true } },
    },
  });
  const ids = shops.map((s) => s.id);
  const monthStart = startOfMonthInTz();
  const [stamps30d, redeems, waMonth, rules, settings, setup, health] = await Promise.all([
    prisma.stampRequest.groupBy({
      by: ["shopId"],
      where: { shopId: { in: ids }, type: "STAMP", status: "APPROVED", createdAt: { gte: since } },
      _count: { _all: true },
    }),
    prisma.win.groupBy({
      by: ["shopId"],
      where: { shopId: { in: ids }, status: "REDEEMED" },
      _count: { _all: true },
    }),
    prisma.whatsAppMessage.groupBy({
      by: ["shopId", "kind", "status"],
      where: { createdAt: { gte: monthStart }, status: { in: ["SENT", "MOCK"] }, shopId: { in: ids } },
      _count: { _all: true },
    }),
    billingRules(),
    platformSettings(),
    setupChecklists(ids),
    shopHealth(shops),
  ]);
  const wa = (shopId: string, kind: "OTP" | "REWARD", statuses: string[]) =>
    waMonth.filter((r) => r.shopId === shopId && r.kind === kind && statuses.includes(r.status)).reduce((n, r) => n + r._count._all, 0);

  return shops.map((s) => {
    const sentOtp = wa(s.id, "OTP", ["SENT"]);
    const sentReward = wa(s.id, "REWARD", ["SENT"]);
    return {
      id: s.id,
      slug: s.slug,
      name: s.name,
      nameGu: s.nameGu,
      tagline: s.tagline,
      themeAccent: s.themeAccent,
      isActive: s.isActive,
      allowedSkins: normalizeAllowedSkins(s.allowedSkins),
      customerSkin: effectiveSkin(s.customerSkin, s.allowedSkins),
      createdAt: s.createdAt.toISOString(),
      owner: s.users[0] ?? null,
      customers: s._count.customers,
      offers: s._count.offers,
      stamps30d: stamps30d.find((r) => r.shopId === s.id)?._count._all ?? 0,
      rewardsRedeemed: redeems.find((r) => r.shopId === s.id)?._count._all ?? 0,
      plan: s.plan,
      trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
      paidUntil: s.paidUntil?.toISOString() ?? null,
      subscription: subscriptionState(s, rules),
      limits: {
        maxStaff: s.maxStaff,
        maxOffers: s.maxOffers,
        rewardImages: s.rewardImagesAllowed,
        welcomeStamps: s.welcomeStampsAllowed,
        standeePro: s.standeeProAllowed,
        scratchCard: s.scratchAllowed,
        digitalMenu: s.menuAllowed,
        luckyDraw: s.luckyDrawAllowed,
      },
      category: s.category,
      modules: {
        stamp: s.stampEnabled,
        scratch: s.scratchEnabled && s.scratchAllowed,
        menu: s.menuEnabled && s.menuAllowed,
        luckyDraw: s.luckyDrawEnabled && s.luckyDrawAllowed,
      },
      setup: setup.get(s.id) ?? [],
      health: health.get(s.id)!,
      whatsapp: {
        rewardAlertsAllowed: s.waRewardAlertsAllowed,
        rewardAlertsEnabled: s.waRewardAlertsEnabled,
        monthlyLimit: s.waMonthlyLimit,
        otpThisMonth: wa(s.id, "OTP", ["SENT", "MOCK"]),
        rewardThisMonth: wa(s.id, "REWARD", ["SENT", "MOCK"]),
        costThisMonth: Math.round((sentOtp * settings.waCostOtp + sentReward * settings.waCostReward) * 100) / 100,
      },
    };
  });
}
