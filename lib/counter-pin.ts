import "server-only";
import { randomInt } from "node:crypto";
import type { Shop } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { rateLimit, redis } from "./redis";
import { toCardState } from "./serialize";
import { cooldownRemaining, isBlockedFull } from "./stamps";
import type { Role } from "./jwt";
import { planVisit, runVisit, settleChoicesNow, settleDueChoices, type VisitMode } from "./visits";

/**
 * Counter PIN: the customer taps "Get PIN" and their page shows a 4-digit PIN for 5 minutes.
 * Staff type it (with the bill) to give the stamp, or to record the bill when no card can take
 * a stamp, so stamps only happen at the counter and staff always see whose card it is. The PIN
 * only says who the customer is: the stamp rules are checked when staff give the stamp.
 *
 * Redis keys, per shop:
 *   pin:code:{shop}:{pin}       → {customerId, issuedAt}   (valid 5 min + 1 min grace)
 *   pin:cust:{shop}:{customer}  → {pin, issuedAt, expiresAt} (the PIN on show, 5 min)
 *   pin:used:{shop}:{customer}  → when a PIN of theirs was last used (older PINs then stop)
 */

export const PIN_SECONDS = 300;
/** A PIN that just changed still works this long, for staff who were half way through typing it. */
const GRACE_SECONDS = 60;
/** Wrong PINs one staff member may type per minute. */
const WRONG_PER_MINUTE = 12;

const codeKey = (shopId: string, pin: string) => `pin:code:${shopId}:${pin}`;
const custKey = (shopId: string, customerId: string) => `pin:cust:${shopId}:${customerId}`;
const usedKey = (shopId: string, customerId: string) => `pin:used:${shopId}:${customerId}`;

export type OfferStatus = "ready" | "wait" | "full";

export interface PinOffer {
  id: string;
  title: string;
  titleGu: string | null;
  totalStamps: number;
  stamps: number;
  status: OfferStatus;
  waitSeconds: number;
  instantAmount: number | null;
}

/** Which of the shop's active offers can take a stamp for this customer right now. */
export async function offerStatuses(shopId: string, customerId: string): Promise<PinOffer[]> {
  const offers = await prisma.offer.findMany({
    where: { shopId, isActive: true },
    include: { rewards: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const cards = await prisma.customerCard.findMany({ where: { customerId, offerId: { in: offers.map((o) => o.id) } } });
  return Promise.all(
    offers.map(async (offer) => {
      const card = cards.find((c) => c.offerId === offer.id);
      const state = card ? toCardState(card) : null;
      const waitSeconds = await cooldownRemaining(customerId, offer.id);
      const status: OfferStatus = isBlockedFull(offer, state) ? "full" : waitSeconds > 0 ? "wait" : "ready";
      return {
        id: offer.id,
        title: offer.title,
        titleGu: offer.titleGu,
        totalStamps: offer.totalStamps,
        stamps: state?.currentStamps ?? 0,
        status,
        waitSeconds,
        instantAmount: offer.instantAmount,
      };
    }),
  );
}

async function revoke(shopId: string, customerId: string) {
  const current = await redis.get(custKey(shopId, customerId));
  if (current) {
    const { pin } = JSON.parse(current) as { pin: string };
    await redis.del(codeKey(shopId, pin));
  }
  await redis.del(custKey(shopId, customerId));
}

export interface PinView {
  pin: string | null;
  /** When this PIN stops working (ISO). */
  expiresAt: string | null;
  /** Kept for older pages; always null now (each card shows its own wait). */
  nextIn: number | null;
  /** "off": the shop isn't giving stamps, so there's no PIN button. */
  reason: "off" | null;
  /** Cards this PIN can stamp right now, shown under it. */
  readyCards: { title: string; titleGu: string | null }[];
  /** "ALL": one visit can stamp every card listed; "ONE": one card per bill. */
  stampsPerBill: "ONE" | "ALL";
}

/** PINs one customer may ask for in 10 minutes. */
const PINS_PER_10_MIN = 12;

/**
 * The customer's PIN: the one on show while it has more than a few seconds left, else none
 * (`create`: a new one, when they tap "Get PIN"). Any customer can have one while the shop gives
 * stamps, even when every card is waiting: the bill can still count, and a big bill can still stamp.
 */
export async function currentPin(
  shop: Pick<Shop, "id" | "stampEnabled" | "stampsPerBill">,
  customerId: string,
  create = false,
): Promise<PinView> {
  const base = { readyCards: [] as PinView["readyCards"], stampsPerBill: shop.stampsPerBill, nextIn: null };
  const statuses = shop.stampEnabled ? await offerStatuses(shop.id, customerId) : [];
  if (!statuses.length) {
    await revoke(shop.id, customerId);
    return { ...base, pin: null, expiresAt: null, reason: "off" };
  }
  const ready = { ...base, readyCards: statuses.filter((o) => o.status === "ready").map((o) => ({ title: o.title, titleGu: o.titleGu })) };

  const existing = await redis.get(custKey(shop.id, customerId));
  if (existing) {
    const current = JSON.parse(existing) as { pin: string; expiresAt: number };
    if (current.expiresAt - Date.now() > 5_000) {
      return { ...ready, pin: current.pin, expiresAt: new Date(current.expiresAt).toISOString(), reason: null };
    }
  }
  if (!create) return { ...ready, pin: null, expiresAt: null, reason: null };
  const wait = await rateLimit(`pinmake:${shop.id}:${customerId}`, PINS_PER_10_MIN, 600);
  if (wait > 0) throw new HttpError(429, "Too many PINs. Wait a few minutes.", "PIN_TOO_MANY", { retryAfter: wait });

  // A new PIN, unique in this shop among PINs that still work.
  const issuedAt = Date.now();
  for (let i = 0; i < 40; i++) {
    const pin = String(randomInt(10_000)).padStart(4, "0");
    const taken = await redis.set(codeKey(shop.id, pin), JSON.stringify({ customerId, issuedAt }), "EX", PIN_SECONDS + GRACE_SECONDS, "NX");
    if (taken !== "OK") continue;
    const expiresAt = issuedAt + PIN_SECONDS * 1000;
    await redis.set(custKey(shop.id, customerId), JSON.stringify({ pin, issuedAt, expiresAt }), "EX", PIN_SECONDS);
    return { ...ready, pin, expiresAt: new Date(expiresAt).toISOString(), reason: null };
  }
  throw new HttpError(503, "Couldn't make a PIN right now. Try again.", "PIN_BUSY");
}

/** The customer a typed PIN belongs to, or a 404 (wrong PINs are rate limited per staff member). */
async function resolvePin(shopId: string, userId: string, pin: string) {
  // Every try counts; a right PIN is given back below. Over the limit, nothing is looked up,
  // so guessing can't go on.
  const blocked = await rateLimit(`pinwrong:${shopId}:${userId}`, WRONG_PER_MINUTE, 60);
  if (blocked > 0) throw new HttpError(429, "Too many wrong PINs. Wait a minute.", "PIN_TOO_MANY", { retryAfter: blocked });
  const raw = /^\d{4}$/.test(pin) ? await redis.get(codeKey(shopId, pin)) : null;
  const hit = raw ? (JSON.parse(raw) as { customerId: string; issuedAt: number }) : null;
  // A PIN issued before the customer's last stamp no longer works.
  const usedAt = hit ? Number((await redis.get(usedKey(shopId, hit.customerId))) ?? 0) : 0;
  if (!hit || hit.issuedAt <= usedAt) throw new HttpError(404, "No customer has this PIN right now", "PIN_UNKNOWN");
  // A right PIN doesn't count against the staff member.
  await redis.decr(`rl:pinwrong:${shopId}:${userId}`);
  const customer = await prisma.customer.findFirst({ where: { id: hit.customerId, shopId } });
  if (!customer) throw new HttpError(404, "No customer has this PIN right now", "PIN_UNKNOWN");
  return customer;
}

/** Staff typed a PIN: who is it, and which cards can take a stamp. */
export async function lookupPin(args: { shopId: string; userId: string; pin: string }) {
  const customer = await resolvePin(args.shopId, args.userId, args.pin);
  // A new bill: the customer's open card choice gets its stamp first, so the cards shown are current.
  await settleChoicesNow(customer.id);
  void settleDueChoices();
  const [offers, shop] = await Promise.all([
    offerStatuses(args.shopId, customer.id),
    prisma.shop.findUniqueOrThrow({ where: { id: args.shopId }, select: { pinBillRequired: true, stampsPerBill: true } }),
  ]);
  return {
    customer: { name: customer.name, phoneLast4: customer.phone.slice(-4), totalVisits: customer.totalVisits },
    offers,
    billRequired: shop.pinBillRequired,
    stampsPerBill: shop.stampsPerBill,
  };
}

/**
 * Staff confirmed: stamp the chosen card(s), let the customer choose, or record the bill only;
 * then retire the PIN so it can't be used again.
 */
export async function stampByPin(args: {
  shopId: string;
  userId: string;
  role: Role;
  pin: string;
  mode: VisitMode;
  offerIds: string[];
  billAmount: number | null;
  key?: string | null;
}) {
  const customer = await resolvePin(args.shopId, args.userId, args.pin);
  const rules = { ...args, customerId: customer.id, method: "PIN" as const };
  await settleChoicesNow(customer.id);
  // Every rule first, so a refused stamp leaves the PIN working.
  const plan = await planVisit(rules);

  // Retire the PIN first, so two quick taps (or two counters) can't both use it.
  const claimed = await redis.set(`pin:lock:${args.shopId}:${customer.id}`, "1", "EX", 10, "NX");
  if (claimed !== "OK") throw new HttpError(409, "This PIN is already being used", "PIN_UNKNOWN");
  try {
    await redis.set(usedKey(args.shopId, customer.id), String(Date.now()), "EX", PIN_SECONDS + GRACE_SECONDS);
    await revoke(args.shopId, customer.id);
    return await runVisit(rules, plan, customer.name);
  } finally {
    await redis.del(`pin:lock:${args.shopId}:${customer.id}`);
  }
}
