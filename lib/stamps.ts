import "server-only";
import { Prisma } from "@prisma/client";
import type { Offer, OfferReward, Shop } from "@prisma/client";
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
/**
 * How long whoever handled a request can undo it (the screen offers Undo for 10 seconds,
 * the phone alert for 30). WhatsApp reward alerts wait this long, so an undone stamp sends none.
 */
export const UNDO_WINDOW_MS = 60 * 1000;

type OfferWithRewards = Offer & { rewards: OfferReward[] };

// ─── Undo snapshots ──────────────────────────────────────────────────────

interface CardSnap {
  currentStamps: number;
  completedCycles: number;
  redeemedRewardIds: string[];
}

/** Card state just before and after an approval, stored on the request. */
interface Snapshot {
  v: 1;
  before: CardSnap;
  after: CardSnap;
}

const EMPTY_CARD: CardSnap = { currentStamps: 0, completedCycles: 0, redeemedRewardIds: [] };

const snap = (card: CardSnap): CardSnap => ({
  currentStamps: card.currentStamps,
  completedCycles: card.completedCycles,
  redeemedRewardIds: [...card.redeemedRewardIds],
});

const sameCard = (a: CardSnap, b: CardSnap) =>
  a.currentStamps === b.currentStamps &&
  a.completedCycles === b.completedCycles &&
  a.redeemedRewardIds.length === b.redeemedRewardIds.length &&
  a.redeemedRewardIds.every((id, i) => id === b.redeemedRewardIds[i]);

function parseSnapshot(value: Prisma.JsonValue | null): Snapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v.v !== 1 || typeof v.before !== "object" || typeof v.after !== "object") return null;
  return value as unknown as Snapshot;
}

const toJson = (snapshot: Snapshot) => snapshot as unknown as Prisma.InputJsonValue;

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
  const before = snap(card);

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
  return { card: updated, snapshot: { v: 1, before, after: snap(updated) } satisfies Snapshot };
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
  return { card: updated, reward, snapshot: { v: 1, before: snap(card), after: snap(updated) } satisfies Snapshot };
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
  notifyShop(shop.id, {
    title,
    body,
    url: "/admin",
    tag: created.id,
    requestId: created.id,
    requestType: type,
    customerName: item.customer.name,
  }).catch((err) => console.error("[push] notify failed", err));

  return created;
}

// ─── Merchant approves / declines ────────────────────────────────────────

/**
 * WhatsApps the customer about rewards this stamp unlocked, once the undo window has
 * passed and only if the stamp still stands (not undone, not undone and accepted again).
 */
function scheduleUnlockAlerts(
  request: { id: string; handledAt: Date },
  args: {
    shopId: string;
    offer: OfferWithRewards;
    before: number;
    after: number;
    phone: string;
    customerName: string;
    shopName: string;
  },
) {
  const unlocked = args.offer.rewards.filter((r) => r.stampsRequired > args.before && r.stampsRequired <= args.after);
  if (unlocked.length === 0) return;
  const timer = setTimeout(() => {
    void (async () => {
      const current = await prisma.stampRequest.findUnique({
        where: { id: request.id },
        select: { status: true, handledAt: true },
      });
      if (current?.status !== "APPROVED" || current.handledAt?.getTime() !== request.handledAt.getTime()) return;
      for (const reward of unlocked) {
        await sendRewardAlert({
          shopId: args.shopId,
          phone: args.phone,
          customerName: args.customerName,
          rewardTitle: reward.rewardTitle,
          shopName: args.shopName,
        });
      }
    })().catch((err) => console.error("[whatsapp] scheduled reward alert failed", err));
  }, UNDO_WINDOW_MS + 2_000);
  timer.unref?.();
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
      const { card, snapshot } = await applyStamp(tx, { shopId, customerId: request.customerId, offer: request.offer });
      await tx.stampRequest.update({ where: { id: request.id }, data: { snapshot: toJson(snapshot) } });
      return { card, rewardTitle: undefined as string | undefined };
    }
    if (!request.rewardId) throw new HttpError(409, "Reward missing on request", "REWARD_LOCKED");
    const { card, reward, snapshot } = await applyRedeem(tx, {
      customerId: request.customerId,
      offer: request.offer,
      rewardId: request.rewardId,
    });
    await tx.stampRequest.update({ where: { id: request.id }, data: { snapshot: toJson(snapshot) } });
    return { card, rewardTitle: reward.rewardTitle };
  });

  if (request.type === "STAMP") {
    await startCooldown(request.customerId, request.offerId, request.shop.cooldownHours);
    scheduleUnlockAlerts({ id: request.id, handledAt: handledData.handledAt }, {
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
        fromCounter: true,
      },
    });
    if (type === "STAMP") {
      const { card, snapshot } = await applyStamp(tx, { shopId, customerId, offer });
      await tx.stampRequest.update({ where: { id: request.id }, data: { snapshot: toJson(snapshot) } });
      return { request, card, rewardTitle: undefined as string | undefined };
    }
    if (!args.rewardId) throw new HttpError(400, "Choose a reward to redeem", "VALIDATION");
    const { card, reward, snapshot } = await applyRedeem(tx, { customerId, offer, rewardId: args.rewardId });
    await tx.stampRequest.update({ where: { id: request.id }, data: { snapshot: toJson(snapshot) } });
    return { request, card, rewardTitle: reward.rewardTitle };
  });

  if (type === "STAMP") {
    await startCooldown(customerId, offerId, shop.cooldownHours);
    scheduleUnlockAlerts({ id: result.request.id, handledAt: result.request.handledAt! }, {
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
  return { card: cardState, requestId: result.request.id };
}

// ─── Undo and owner correction ───────────────────────────────────────────

/**
 * Undoes an accepted or declined request, or (owner only, any time) reverses an accepted one.
 *
 * Within the undo window a customer's request goes back to the queue, as if never handled.
 * Otherwise it is marked REVERSED and its stamp or redemption is taken off the card:
 * exactly as before when the card hasn't changed since, else one stamp is removed (or the
 * reward is marked unused) as long as the card is still in the same round.
 */
export async function reverseRequest(args: {
  requestId: string;
  shopId: string;
  userId: string;
  role: "SUPER_ADMIN" | "SHOP_OWNER" | "STAFF";
}): Promise<{ status: "PENDING" | "REVERSED"; card: CardState | null }> {
  const { requestId, shopId, userId } = args;
  const request = await prisma.stampRequest.findFirst({
    where: { id: requestId, shopId },
    include: { customer: true, offer: { include: { rewards: true } }, shop: true },
  });
  if (!request) throw new HttpError(404, "Request not found", "NOT_FOUND");
  if ((request.status !== "APPROVED" && request.status !== "DECLINED") || !request.handledAt) {
    throw new HttpError(409, "This can't be undone", "NOT_REVERSIBLE");
  }

  const now = Date.now();
  const withinWindow = now - request.handledAt.getTime() <= UNDO_WINDOW_MS;
  const isOwner = args.role === "SHOP_OWNER";
  if (!isOwner && (!withinWindow || request.handledById !== userId)) {
    throw new HttpError(403, "It's too late to undo this here. Ask the owner to reverse it.", "UNDO_EXPIRED");
  }
  // A customer's request returns to the queue if there's still time to handle it again.
  const backToQueue = withinWindow && !request.fromCounter && request.expiresAt.getTime() > now + 5_000;
  if (request.status === "DECLINED" && !backToQueue) {
    throw new HttpError(409, "This can't be reopened now. The customer can claim again.", "NOT_REVERSIBLE");
  }

  // Work out the card to write back (approved requests only).
  const cardWhere = { customerId_offerId: { customerId: request.customerId, offerId: request.offerId } };
  let restored: CardSnap | null = null;
  let current: CardSnap = EMPTY_CARD;
  if (request.status === "APPROVED") {
    const snapshot = parseSnapshot(request.snapshot);
    if (!snapshot) throw new HttpError(409, "This was recorded before corrections were available", "NOT_REVERSIBLE");
    const existing = await prisma.customerCard.findUnique({ where: cardWhere });
    current = existing ? snap(existing) : EMPTY_CARD;
    if (sameCard(current, snapshot.after)) {
      restored = snapshot.before;
    } else if (current.completedCycles === snapshot.after.completedCycles) {
      if (request.type === "STAMP" && current.currentStamps > 0) {
        restored = { ...current, currentStamps: current.currentStamps - 1 };
      } else if (request.type === "REDEEM" && request.rewardId && current.redeemedRewardIds.includes(request.rewardId)) {
        restored = { ...current, redeemedRewardIds: current.redeemedRewardIds.filter((id) => id !== request.rewardId) };
      }
    }
    if (!restored) {
      throw new HttpError(409, "This card has started a new round since, so this can't be reversed", "CARD_CHANGED");
    }
  }

  const card = await prisma.$transaction(async (tx) => {
    const claimed = await tx.stampRequest.updateMany({
      where: { id: request.id, status: request.status, handledAt: request.handledAt },
      data: backToQueue
        ? { status: "PENDING", handledById: null, handledAt: null, billAmount: null, note: null, snapshot: Prisma.DbNull }
        : { status: "REVERSED", reversedById: userId, reversedAt: new Date() },
    });
    if (claimed.count === 0) throw new HttpError(409, "This request was already changed", "ALREADY_HANDLED");
    if (!restored) return null;

    // Something else changed the card while we worked it out: give up rather than overwrite it.
    const latestCard = await tx.customerCard.findUnique({ where: cardWhere });
    if (!sameCard(latestCard ? snap(latestCard) : EMPTY_CARD, current)) {
      throw new HttpError(409, "The card just changed. Try again.", "RETRY");
    }

    const written = await tx.customerCard.upsert({
      where: cardWhere,
      create: { shopId, customerId: request.customerId, offerId: request.offerId, ...restored },
      update: restored,
    });
    if (request.type === "STAMP") {
      // One visit fewer; the last visit is now the latest stamp that still stands.
      const latest = await tx.stampRequest.findFirst({
        where: { customerId: request.customerId, type: "STAMP", status: "APPROVED" },
        orderBy: { handledAt: "desc" },
        select: { handledAt: true },
      });
      await tx.customer.updateMany({
        where: { id: request.customerId, totalVisits: { gt: 0 } },
        data: { totalVisits: { decrement: 1 } },
      });
      await tx.customer.update({ where: { id: request.customerId }, data: { lastVisitAt: latest?.handledAt ?? null } });
    }
    return written;
  });

  // The cooldown now follows the latest stamp on this card that still stands.
  if (request.status === "APPROVED" && request.type === "STAMP") {
    const latest = await prisma.stampRequest.findFirst({
      where: { customerId: request.customerId, offerId: request.offerId, type: "STAMP", status: "APPROVED" },
      orderBy: { handledAt: "desc" },
      select: { handledAt: true },
    });
    const left = latest?.handledAt
      ? latest.handledAt.getTime() + request.shop.cooldownHours * 3_600_000 - Date.now()
      : 0;
    const key = cooldownKey(request.customerId, request.offerId);
    if (left > 1_000) await redis.set(key, "1", "EX", Math.ceil(left / 1000));
    else await redis.del(key);
  }

  const status = backToQueue ? ("PENDING" as const) : ("REVERSED" as const);
  const cardState = card ? toCardState(card) : null;
  const event = {
    type: "request.updated" as const,
    requestId: request.id,
    shopId,
    offerId: request.offerId,
    requestType: request.type,
    status,
    ...(cardState ? { card: cardState } : {}),
  };
  if (backToQueue) {
    const fresh = await prisma.stampRequest.findUniqueOrThrow({ where: { id: request.id }, include: queueInclude });
    await publish(channels.shop(shopId), { type: "request.created", request: toQueueItem(fresh), requeued: true });
  } else {
    await publish(channels.shop(shopId), event);
  }
  await publish(channels.customer(request.customer.phone), event);
  return { status, card: cardState };
}
