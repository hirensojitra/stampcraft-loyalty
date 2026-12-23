import "server-only";
import { prisma } from "./db";
import { createCustomer } from "./new-customer";
import { HttpError } from "./http";
import { cooldownRemaining, expireStale } from "./stamps";
import { openChoice, settleDueChoices } from "./visits";
import { toCardState, toPublicOffer, toPublicShop } from "./serialize";
import { expireWins, recentWinners, toWinItem } from "./wins";
import { expireScratchCards } from "./scratch";
import { publicLuckyDraws } from "./lucky-draw";
import type { PublicMenuSection } from "./types";
import { showDevMockBanner } from "./whatsapp";
import type { CustomerClaims } from "./jwt";
import type { CustomerView } from "./types";

/** Ask for a Google review at most this often, and never again once the customer taps through. */
export const REVIEW_PROMPT_INTERVAL_MS = 30 * 24 * 3600 * 1000;

export async function findActiveShop(slug: string) {
  const shop = await prisma.shop.findUnique({ where: { slug }, include: { category: { select: { name: true, nameGu: true, icon: true } } } });
  if (!shop) throw new HttpError(404, "Shop not found", "NOT_FOUND");
  if (!shop.isActive) throw new HttpError(403, "This shop is not accepting stamps right now", "SHOP_INACTIVE");
  return shop;
}

/**
 * Ensures a Customer row exists for this shop once the phone is WhatsApp-verified.
 * A new customer needs a name first: without one this throws NAME_REQUIRED.
 */
export async function upsertVerifiedCustomer(shopId: string, session: CustomerClaims) {
  const existing = await prisma.customer.findUnique({ where: { shopId_phone: { shopId, phone: session.phone } } });
  if (existing) return existing;
  const name = session.name.trim();
  if (name.length < 2) throw new HttpError(409, "Please tell us your name first", "NAME_REQUIRED");
  return createCustomer(shopId, { name, phone: session.phone, waVerified: true });
}

/** Below this, "2 people got this" reads as weak rather than persuasive, so it is not shown. */
const SOCIAL_PROOF_MIN = 3;

/** Customers who won each stamp card reward in the last 30 days. */
async function rewardSocialProof(shopId: string): Promise<Record<string, number>> {
  const rows = await prisma.win.groupBy({
    by: ["rewardId"],
    where: {
      shopId,
      source: "STAMP_CARD",
      status: { in: ["PENDING", "REDEEMED"] },
      rewardId: { not: null },
      wonAt: { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) },
    },
    _count: { _all: true },
  });
  const out: Record<string, number> = {};
  for (const r of rows) if (r.rewardId && r._count._all >= SOCIAL_PROOF_MIN) out[r.rewardId] = r._count._all;
  return out;
}

/** The shop's menu, sections and items in order. Sections with nothing in them are left out. */
export async function publicMenu(shopId: string): Promise<PublicMenuSection[]> {
  const sections = await prisma.menuSection.findMany({
    where: { shopId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { items: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
  });
  return sections
    .filter((s) => s.items.length > 0)
    .map((s) => ({
      id: s.id,
      name: s.name,
      nameGu: s.nameGu,
      items: s.items.map((i) => ({
        id: i.id,
        name: i.name,
        nameGu: i.nameGu,
        description: i.description,
        price: i.price,
        imageUrl: i.imageUrl,
        diet: i.diet,
        isAvailable: i.isAvailable,
        redeemable: i.redeemable,
      })),
    }));
}

export async function buildCustomerView(slug: string, session: CustomerClaims | null): Promise<CustomerView> {
  const shop = await findActiveShop(slug);
  const offers = await prisma.offer.findMany({
    where: { shopId: shop.id, isActive: true },
    include: { rewards: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  const view: CustomerView = {
    shop: toPublicShop(shop),
    offers: offers.map(toPublicOffer),
    customer: null,
    cards: {},
    pending: {},
    cooldowns: {},
    devMock: await showDevMockBanner(),
    askReview: false,
    needsName: false,
    socialProof: shop.showSocialProof ? await rewardSocialProof(shop.id) : {},
    menu: [],
    wins: [],
    scratchCards: [],
    luckyDraws: [],
    choice: null,
    winners: [],
    scratchRules: null,
  };
  if (view.shop.modules.scratch) {
    view.scratchRules = {
      perVisit: shop.scratchPerVisit,
      milestones: [...shop.scratchMilestones].sort((a, b) => a - b),
      limitCount: shop.scratchLimitCount,
      limitPeriod: shop.scratchLimitPeriod === "week" ? "week" : "day",
      expiryHours: shop.scratchExpiryHours,
      style: shop.scratchStyle,
    };
  }
  if (view.shop.modules.menu) view.menu = await publicMenu(shop.id);
  if (shop.showSocialProof && (view.shop.modules.stamp || view.shop.modules.scratch)) view.winners = await recentWinners(shop.id);

  if (!session) {
    view.luckyDraws = await publicLuckyDraws(shop, null);
    return view;
  }
  const hasReviewLink = Boolean(view.shop.socialLinks.googleReview);

  // Card choices past their 12 hours get their stamp before the page shows the cards.
  void settleDueChoices();
  const found = await prisma.customer.findUnique({ where: { shopId_phone: { shopId: shop.id, phone: session.phone } }, select: { id: true } });
  if (found) await settleDueChoices(found.id);
  const customer = found
    ? await prisma.customer.findUnique({ where: { id: found.id }, include: { cards: true } })
    : null;
  view.luckyDraws = await publicLuckyDraws(shop, customer?.id ?? null);

  view.customer = {
    name: customer?.name ?? session.name,
    phone: session.phone,
    totalVisits: customer?.totalVisits ?? 0,
  };
  if (!customer) {
    // First visit to this shop: ask for a name before showing the card, unless the
    // signed-in session already carries one.
    view.needsName = session.name.trim().length < 2;
    view.askReview = hasReviewLink;
    return view;
  }
  view.askReview =
    hasReviewLink &&
    !customer.reviewClickedAt &&
    (!customer.reviewAskedAt || customer.reviewAskedAt.getTime() < Date.now() - REVIEW_PROMPT_INTERVAL_MS);

  await expireStale({ customerId: customer.id });
  const pending = await prisma.stampRequest.findMany({
    where: { customerId: customer.id, status: "PENDING" },
  });

  for (const card of customer.cards) view.cards[card.offerId] = toCardState(card);
  view.choice = view.shop.modules.stamp ? await openChoice(customer.id) : null;
  await expireWins({ customerId: customer.id });
  if (view.shop.modules.scratch) await expireScratchCards({ customerId: customer.id });
  const [wins, scratch] = await Promise.all([
    prisma.win.findMany({ where: { customerId: customer.id, status: { not: "CANCELLED" } }, orderBy: { wonAt: "desc" }, take: 50 }),
    view.shop.modules.scratch
      ? prisma.scratchCard.findMany({ where: { customerId: customer.id, scratchedAt: null, expiredAt: null }, orderBy: { createdAt: "asc" } })
      : Promise.resolve([]),
  ]);
  view.wins = wins.map(toWinItem);
  view.scratchCards = scratch.map((c) => ({
    id: c.id,
    reason: c.reason === "bonus" ? "bonus" : "visit",
    createdAt: c.createdAt.toISOString(),
    expiresAt: c.expiresAt?.toISOString() ?? null,
  }));
  for (const p of pending) {
    view.pending[p.offerId] = { id: p.id, type: p.type, rewardId: p.rewardId, expiresAt: p.expiresAt.toISOString() };
  }
  const cooldowns = await Promise.all(offers.map((o) => cooldownRemaining(customer.id, o.id)));
  offers.forEach((o, i) => {
    if (cooldowns[i]! > 0) view.cooldowns[o.id] = cooldowns[i]!;
  });

  return view;
}
