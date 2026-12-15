import "server-only";
import { prisma } from "./db";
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

/** Ensures a Customer row exists for this shop once the phone is WhatsApp-verified. */
export async function upsertVerifiedCustomer(shopId: string, session: CustomerClaims, verifiedNow = false) {
  return prisma.customer.upsert({
    where: { shopId_phone: { shopId, phone: session.phone } },
    create: { shopId, phone: session.phone, name: session.name || "Customer", waVerifiedAt: new Date() },
    update: verifiedNow ? { name: session.name || undefined, waVerifiedAt: new Date() } : {},
  });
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
