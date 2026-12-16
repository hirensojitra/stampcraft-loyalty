import "server-only";
import { prisma } from "./db";
import { createCustomer } from "./new-customer";
import { HttpError } from "./http";
import { cooldownRemaining, expireStale } from "./stamps";
import { toCardState, toPublicOffer, toPublicShop } from "./serialize";
import { showDevMockBanner } from "./whatsapp";
import type { CustomerClaims } from "./jwt";
import type { CustomerView } from "./types";

/** Ask for a Google review at most this often, and never again once the customer taps through. */
export const REVIEW_PROMPT_INTERVAL_MS = 30 * 24 * 3600 * 1000;

export async function findActiveShop(slug: string) {
  const shop = await prisma.shop.findUnique({ where: { slug } });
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

/** Customers who received each reward in the last 30 days, from approved redemptions. */
async function rewardSocialProof(shopId: string): Promise<Record<string, number>> {
  const rows = await prisma.stampRequest.groupBy({
    by: ["rewardId"],
    where: {
      shopId,
      type: "REDEEM",
      status: "APPROVED",
      reversedAt: null,
      rewardId: { not: null },
      handledAt: { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) },
    },
    _count: { _all: true },
  });
  const out: Record<string, number> = {};
  for (const r of rows) if (r.rewardId && r._count._all >= SOCIAL_PROOF_MIN) out[r.rewardId] = r._count._all;
  return out;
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
  };

  if (!session) return view;
  const hasReviewLink = Boolean(view.shop.socialLinks.googleReview);

  const customer = await prisma.customer.findUnique({
    where: { shopId_phone: { shopId: shop.id, phone: session.phone } },
    include: { cards: true },
  });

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
  for (const p of pending) {
    view.pending[p.offerId] = { id: p.id, type: p.type, rewardId: p.rewardId, expiresAt: p.expiresAt.toISOString() };
  }
  const cooldowns = await Promise.all(offers.map((o) => cooldownRemaining(customer.id, o.id)));
  offers.forEach((o, i) => {
    if (cooldowns[i]! > 0) view.cooldowns[o.id] = cooldowns[i]!;
  });

  return view;
}
