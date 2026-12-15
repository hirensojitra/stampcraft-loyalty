import "server-only";
import type { Offer, OfferReward, Prisma, Shop } from "@prisma/client";
import { prisma } from "./db";
import { redis } from "./redis";
import { HttpError } from "./http";
import { haversineMeters } from "./geo";
import { channels, publish } from "./realtime";
import { notifyShop } from "./push";
import { sendRewardAlert } from "./whatsapp";
import { queueInclude, toCardState, toQueueItem } from "./serialize";
import type { CardState, RequestType } from "./types";

export const PENDING_TTL_MS = 10 * 60 * 1000;

type OfferWithRewards = Offer & { rewards: OfferReward[] };

// ─── Cooldown (Redis) ────────────────────────────────────────────────────

const cooldownKey = (customerId: string, offerId: string) => `cd:stamp:${customerId}:${offerId}`;

export async function cooldownRemaining(customerId: string, offerId: string): Promise<number> {
  const ttl = await redis.ttl(cooldownKey(customerId, offerId));
  return ttl > 0 ? ttl : 0;
}

export async function startCooldown(customerId: string, offerId: string, hours: number): Promise<void> {
  if (hours <= 0) return;
  await redis.set(cooldownKey(customerId, offerId), "1", "EX", Math.round(hours * 3600));
}

// ─── Card rules ──────────────────────────────────────────────────────────

/** Rewards the customer can claim right now in the current cycle. */
export function redeemableRewards(offer: OfferWithRewards, card: CardState | null): OfferReward[] {
  if (!card) return [];
  return offer.rewards.filter(
    (r) => card.currentStamps >= r.stampsRequired && !card.redeemedRewardIds.includes(r.id),
  );
}

/** A full card with an unclaimed reward must be redeemed before collecting more stamps. */
export function isBlockedFull(offer: OfferWithRewards, card: CardState | null): boolean {
  if (!card || card.currentStamps < offer.totalStamps) return false;
  return redeemableRewards(offer, card).length > 0;
}

async function applyStamp(
  tx: Prisma.TransactionClient,
  args: { shopId: string; customerId: string; offer: OfferWithRewards },
) {
  const { shopId, customerId, offer } = args;
  const card = await tx.customerCard.upsert({
    where: { customerId_offerId: { customerId, offerId: offer.id } },
    create: { shopId, customerId, offerId: offer.id },
    update: {},
  });

  let { currentStamps, completedCycles, redeemedRewardIds } = card;
  if (currentStamps >= offer.totalStamps) {
    if (isBlockedFull(offer, toCardState(card))) {
      throw new HttpError(409, "Card is full — redeem the reward first", "CARD_FULL");
    }
    // Full card with nothing left to claim: start a fresh cycle.
    currentStamps = 0;
    completedCycles += 1;
    redeemedRewardIds = [];
  }
  currentStamps = Math.min(currentStamps + 1, offer.totalStamps);

  const updated = await tx.customerCard.update({
    where: { id: card.id },
    data: { currentStamps, completedCycles, redeemedRewardIds },
  });
  await tx.customer.update({
    where: { id: customerId },
    data: { totalVisits: { increment: 1 }, lastVisitAt: new Date() },
  });
  return updated;
}

async function applyRedeem(
  tx: Prisma.TransactionClient,
  args: { customerId: string; offer: OfferWithRewards; rewardId: string },
) {
  const { customerId, offer, rewardId } = args;
  const reward = offer.rewards.find((r) => r.id === rewardId);
  if (!reward) throw new HttpError(404, "Reward not found", "NOT_FOUND");

  const card = await tx.customerCard.findUnique({
    where: { customerId_offerId: { customerId, offerId: offer.id } },
  });
  if (!card || card.currentStamps < reward.stampsRequired || card.redeemedRewardIds.includes(reward.id)) {
    throw new HttpError(409, "This reward is not available yet", "REWARD_LOCKED");
  }

  // Claiming the top milestone closes the cycle; earlier milestones are marked as used.
  const closesCycle = reward.stampsRequired >= offer.totalStamps;
  const updated = await tx.customerCard.update({
    where: { id: card.id },
    data: closesCycle
      ? { currentStamps: 0, completedCycles: { increment: 1 }, redeemedRewardIds: [] }
      : { redeemedRewardIds: { push: reward.id } },
  });
  return { card: updated, reward };
}

// ─── Expiry ──────────────────────────────────────────────────────────────

/** Lazily expires PENDING requests past their 10-minute window and notifies listeners. */
export async function expireStale(where: { shopId?: string; customerId?: string }): Promise<void> {
  const stale = await prisma.stampRequest.findMany({
    where: { ...where, status: "PENDING", expiresAt: { lt: new Date() } },
    select: { id: true, shopId: true, offerId: true, type: true, customer: { select: { phone: true } } },
  });
  if (stale.length === 0) return;

  await prisma.stampRequest.updateMany({
    where: { id: { in: stale.map((s) => s.id) }, status: "PENDING" },
    data: { status: "EXPIRED" },
  });

  await Promise.all(
    stale.flatMap((s) => {
      const event = {
        type: "request.updated" as const,
        requestId: s.id,
        shopId: s.shopId,
        offerId: s.offerId,
        requestType: s.type,
        status: "EXPIRED" as const,
      };
      return [publish(channels.shop(s.shopId), event), publish(channels.customer(s.customer.phone), event)];
    }),
  );
}

// ─── Customer creates a request ──────────────────────────────────────────

export async function createCustomerRequest(args: {
  shop: Shop;
  customerId: string;
  offerId: string;
  type: RequestType;
  rewardId?: string | null;
  coords?: { lat: number; lng: number; accuracy?: number } | null;
}) {
  const { shop, customerId, offerId, type } = args;
  await expireStale({ customerId });

  const offer = await prisma.offer.findFirst({
    where: { id: offerId, shopId: shop.id, isActive: true },
    include: { rewards: true },
  });
  if (!offer) throw new HttpError(404, "Offer not found", "NOT_FOUND");

  const existing = await prisma.stampRequest.findFirst({
    where: { customerId, offerId, status: "PENDING" },
    include: queueInclude,
  });
  if (existing) return existing; // idempotent: a second tap re-uses the open request

  if (shop.geofenceMeters && shop.lat != null && shop.lng != null) {
    if (!args.coords) throw new HttpError(400, "Location is required to claim here", "LOCATION_REQUIRED");
    const distance = haversineMeters(shop.lat, shop.lng, args.coords.lat, args.coords.lng);
    const tolerance = Math.min(args.coords.accuracy ?? 0, 100);
    if (distance > shop.geofenceMeters + tolerance) {
      throw new HttpError(403, "You need to be at the shop to claim", "GEOFENCE", { distance: Math.round(distance) });
    }
  }

  const card = await prisma.customerCard.findUnique({ where: { customerId_offerId: { customerId, offerId } } });
  const cardState = card ? toCardState(card) : null;
  let rewardId: string | null = null;

  if (type === "STAMP") {
    const remaining = await cooldownRemaining(customerId, offerId);
    if (remaining > 0) {
      throw new HttpError(429, "Stamp already collected recently", "COOLDOWN", { retryAfter: remaining });
    }
    if (isBlockedFull(offer, cardState)) {
      throw new HttpError(409, "Card is full — redeem the reward first", "CARD_FULL");
    }
  } else {
    if (!args.rewardId) throw new HttpError(400, "Choose a reward to redeem", "VALIDATION");
    const eligible = redeemableRewards(offer, cardState).some((r) => r.id === args.rewardId);
    if (!eligible) throw new HttpError(409, "This reward is not available yet", "REWARD_LOCKED");
    rewardId = args.rewardId;
  }

  const created = await prisma.stampRequest.create({
    data: {
      shopId: shop.id,
      customerId,
      offerId,
      type,
      rewardId,
      expiresAt: new Date(Date.now() + PENDING_TTL_MS),
    },
    include: queueInclude,
  });

  const item = toQueueItem(created);
  await publish(channels.shop(shop.id), { type: "request.created", request: item });

  const title = type === "STAMP" ? "New stamp request" : "Reward redemption";
  const body =
    type === "STAMP"
      ? `${item.customer.name} · ${item.offer.title} (${item.currentStamps}/${item.offer.totalStamps})`
      : `${item.customer.name} · ${item.reward?.rewardTitle ?? ""}`;
  notifyShop(shop.id, { title, body, url: "/admin", tag: created.id }).catch((err) =>
    console.error("[push] notify failed", err),
  );

  return created;
}

// ─── Merchant approves / declines ────────────────────────────────────────

async function announceUnlocks(args: {
  shopId: string;
  offer: OfferWithRewards;
  before: number;
  after: number;
  phone: string;
  customerName: string;
  shopName: string;
}) {
  const unlocked = args.offer.rewards.filter((r) => r.stampsRequired > args.before && r.stampsRequired <= args.after);
  for (const reward of unlocked) {
    await sendRewardAlert({
      shopId: args.shopId,
      phone: args.phone,
      customerName: args.customerName,
      rewardTitle: reward.rewardTitle,
      shopName: args.shopName,
    });
  }
}

export async function handleRequest(args: {
  requestId: string;
  shopId: string;
  userId: string;
  action: "approve" | "decline";
  billAmount?: number | null;
  note?: string | null;
}) {
  const { requestId, shopId, userId, action } = args;
  const request = await prisma.stampRequest.findFirst({
    where: { id: requestId, shopId },
    include: { customer: true, offer: { include: { rewards: true } }, shop: true },
  });
  if (!request) throw new HttpError(404, "Request not found", "NOT_FOUND");
  if (request.status !== "PENDING") throw new HttpError(409, "This request was already handled", "ALREADY_HANDLED");

  const baseEvent = {
    type: "request.updated" as const,
    requestId: request.id,
    shopId,
    offerId: request.offerId,
    requestType: request.type,
  };

  if (request.expiresAt.getTime() < Date.now()) {
    await prisma.stampRequest.updateMany({ where: { id: request.id, status: "PENDING" }, data: { status: "EXPIRED" } });
    const event = { ...baseEvent, status: "EXPIRED" as const };
    await publish(channels.shop(shopId), event);
    await publish(channels.customer(request.customer.phone), event);
    throw new HttpError(410, "This request expired", "EXPIRED");
  }

  const handledData = {
    handledById: userId,
    handledAt: new Date(),
    billAmount: args.billAmount ?? null,
    note: args.note?.trim() || null,
  };

  if (action === "decline") {
    const res = await prisma.stampRequest.updateMany({
      where: { id: request.id, status: "PENDING" },
      data: { status: "DECLINED", ...handledData },
    });
    if (res.count === 0) throw new HttpError(409, "This request was already handled", "ALREADY_HANDLED");
    const event = { ...baseEvent, status: "DECLINED" as const };
    await publish(channels.shop(shopId), event);
    await publish(channels.customer(request.customer.phone), event);
    return { status: "DECLINED" as const, card: null };
  }

  const before = await prisma.customerCard.findUnique({
    where: { customerId_offerId: { customerId: request.customerId, offerId: request.offerId } },
  });

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.stampRequest.updateMany({
      where: { id: request.id, status: "PENDING" },
      data: { status: "APPROVED", ...handledData },
    });
    if (claimed.count === 0) throw new HttpError(409, "This request was already handled", "ALREADY_HANDLED");

    if (request.type === "STAMP") {
      const card = await applyStamp(tx, { shopId, customerId: request.customerId, offer: request.offer });
      return { card, rewardTitle: undefined as string | undefined };
    }
    if (!request.rewardId) throw new HttpError(409, "Reward missing on request", "REWARD_LOCKED");
    const { card, reward } = await applyRedeem(tx, {
      customerId: request.customerId,
      offer: request.offer,
      rewardId: request.rewardId,
    });
    return { card, rewardTitle: reward.rewardTitle };
  });

  if (request.type === "STAMP") {
    await startCooldown(request.customerId, request.offerId, request.shop.cooldownHours);
    void announceUnlocks({
      shopId,
      offer: request.offer,
      before: before && before.currentStamps < request.offer.totalStamps ? before.currentStamps : 0,
      after: result.card.currentStamps,
      phone: request.customer.phone,
      customerName: request.customer.name,
      shopName: request.shop.name,
    });
  }

  const cardState = toCardState(result.card);
  const event = { ...baseEvent, status: "APPROVED" as const, card: cardState, rewardTitle: result.rewardTitle };
  await publish(channels.shop(shopId), event);
  await publish(channels.customer(request.customer.phone), event);
  return { status: "APPROVED" as const, card: cardState };
}

// ─── Merchant counter action (no customer phone needed) ──────────────────

export async function manualAward(args: {
  shopId: string;
  userId: string;
  customerId: string;
  offerId: string;
  type: RequestType;
  rewardId?: string | null;
  billAmount?: number | null;
  note?: string | null;
}) {
  const { shopId, userId, customerId, offerId, type } = args;
  const customer = await prisma.customer.findFirst({ where: { id: customerId, shopId } });
  if (!customer) throw new HttpError(404, "Customer not found", "NOT_FOUND");
  const offer = await prisma.offer.findFirst({ where: { id: offerId, shopId }, include: { rewards: true } });
  if (!offer) throw new HttpError(404, "Offer not found", "NOT_FOUND");
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: shopId } });

  const before = await prisma.customerCard.findUnique({ where: { customerId_offerId: { customerId, offerId } } });

  const result = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const request = await tx.stampRequest.create({
      data: {
        shopId,
        customerId,
        offerId,
        type,
        rewardId: type === "REDEEM" ? args.rewardId ?? null : null,
        status: "APPROVED",
        handledById: userId,
        handledAt: now,
        billAmount: args.billAmount ?? null,
        note: args.note?.trim() || "Counter entry",
        expiresAt: now,
      },
    });
    if (type === "STAMP") {
      const card = await applyStamp(tx, { shopId, customerId, offer });
      return { request, card, rewardTitle: undefined as string | undefined };
    }
    if (!args.rewardId) throw new HttpError(400, "Choose a reward to redeem", "VALIDATION");
    const { card, reward } = await applyRedeem(tx, { customerId, offer, rewardId: args.rewardId });
    return { request, card, rewardTitle: reward.rewardTitle };
  });

  if (type === "STAMP") {
    await startCooldown(customerId, offerId, shop.cooldownHours);
    void announceUnlocks({
      shopId,
      offer,
      before: before && before.currentStamps < offer.totalStamps ? before.currentStamps : 0,
      after: result.card.currentStamps,
      phone: customer.phone,
      customerName: customer.name,
      shopName: shop.name,
    });
  }

  const cardState = toCardState(result.card);
  await publish(channels.customer(customer.phone), {
    type: "request.updated",
    requestId: result.request.id,
    shopId,
    offerId,
    requestType: type,
    status: "APPROVED",
    card: cardState,
    rewardTitle: result.rewardTitle,
  });
  return cardState;
}
