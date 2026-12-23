import "server-only";
import { prisma } from "./db";
import { HttpError } from "./http";
import { redis } from "./redis";
import { offerStatuses } from "./counter-pin";
import { manualAward } from "./stamps";
import type { Role } from "./jwt";
import type { DrawTicketsGiven } from "./types";

/**
 * Giving stamps at the counter, the one place with the rules. Both ways in use it:
 *  - "PIN":   staff typed the PIN on the customer's phone.
 *  - "PHONE": the customer came without their phone, so staff typed their mobile number.
 *
 * Rules, the same for both: stamps must be on for the shop, the bill must be typed when the
 * shop asks for it, a card waiting out its stamp rule or full with an unclaimed reward gets no
 * stamp, and one bill stamps one card unless the owner set "all ready cards". Only the owner,
 * on the number screen, may skip the wait and bill rules, and must give a reason.
 */

export type StampMethod = "PIN" | "PHONE";

export interface GiveStampsArgs {
  shopId: string;
  userId: string;
  role: Role;
  customerId: string;
  offerIds: string[];
  billAmount: number | null;
  method: StampMethod;
  /** Sent once per tap from the screen, so a double tap or a retry can't stamp twice. */
  key?: string | null;
  /** Owner only, number screen only: skip the wait and bill rules, with a reason. */
  overrideReason?: string | null;
}

export interface GivenStamp {
  requestId: string;
  offerId: string;
  offerTitle: string;
  offerTitleGu: string | null;
  totalStamps: number;
  card: Awaited<ReturnType<typeof manualAward>>["card"];
  wins: Awaited<ReturnType<typeof manualAward>>["wins"];
  scratchCards: number;
  drawTickets: DrawTicketsGiven[];
}

/** A bill amount that already skipped a wait for this customer stays "used" this long. */
const BILL_REUSE_SECONDS = 15 * 60;
const billKey = (shopId: string, customerId: string, amount: number) => `bill:used:${shopId}:${customerId}:${amount}`;

/** Checks every rule before anything is written. Throws the first rule that fails. */
export async function checkStampRules(args: GiveStampsArgs) {
  const offerIds = [...new Set(args.offerIds)];
  if (!offerIds.length) throw new HttpError(400, "Choose a card", "CHOOSE_CARD");

  const shop = await prisma.shop.findUniqueOrThrow({
    where: { id: args.shopId },
    select: { stampEnabled: true, pinBillRequired: true, stampsPerBill: true, phoneStampBy: true },
  });
  if (!shop.stampEnabled) throw new HttpError(409, "This shop isn't giving stamps right now", "STAMPS_OFF");
  if (args.method === "PHONE" && args.role === "STAFF" && shop.phoneStampBy === "OWNER") {
    throw new HttpError(403, "Only the shop owner can give stamps by mobile number", "PHONE_STAMP_OWNER_ONLY");
  }

  const override = args.overrideReason?.trim() || null;
  if (args.overrideReason != null && (args.role !== "SHOP_OWNER" || args.method !== "PHONE")) {
    throw new HttpError(403, "Only the owner can skip the stamp rules", "FORBIDDEN");
  }
  if (args.overrideReason != null && (!override || override.length < 3)) {
    throw new HttpError(400, "Write why the rules are skipped", "OVERRIDE_REASON");
  }

  if (shop.pinBillRequired && !args.billAmount && !override) throw new HttpError(400, "Enter the bill amount", "BILL_REQUIRED");
  if (shop.stampsPerBill === "ONE" && offerIds.length > 1) {
    throw new HttpError(400, "One bill gets a stamp on one card", "ONE_CARD_PER_BILL");
  }

  const statuses = await offerStatuses(args.shopId, args.customerId);
  const chosen = offerIds.map((id) => {
    const offer = statuses.find((o) => o.id === id);
    if (!offer) throw new HttpError(404, "Offer not found", "NOT_FOUND");
    if (offer.status === "full") throw new HttpError(409, "Card is full — redeem the reward first", "CARD_FULL");
    if (offer.status === "wait" && !override) {
      throw new HttpError(429, "Stamp already collected recently", "COOLDOWN", { retryAfter: offer.waitSeconds });
    }
    return offer;
  });
  return { chosen, override, shop };
}

/** Gives the stamps once every rule passes. The caller has already found the customer. */
export async function giveStamps(args: GiveStampsArgs): Promise<GivenStamp[]> {
  const { chosen, override } = await checkStampRules(args);

  if (args.key) {
    const first = await redis.set(`stamp:once:${args.shopId}:${args.key}`, "1", "EX", 600, "NX");
    if (first !== "OK") throw new HttpError(409, "This stamp was already given", "ALREADY_GIVEN");
  }
  // One stamp action per customer at a time (two counters, two quick taps).
  const lock = `stamp:lock:${args.shopId}:${args.customerId}`;
  if ((await redis.set(lock, "1", "EX", 15, "NX")) !== "OK") throw new HttpError(409, "A stamp is being given right now", "STAMP_BUSY");

  try {
    // A bill that already skipped a wait for this customer (e.g. typed again with a new PIN
    // for another card) is recorded but doesn't skip a wait a second time.
    const bill = args.billAmount && args.billAmount > 0 ? args.billAmount : null;
    const billFresh = bill ? (await redis.exists(billKey(args.shopId, args.customerId, bill))) === 0 : false;

    const note =
      args.method === "PIN" ? "PIN" : override ? `Phone · rules skipped: ${override.slice(0, 160)}` : "Phone";
    const given: GivenStamp[] = [];
    for (const [i, offer] of chosen.entries()) {
      const result = await manualAward({
        shopId: args.shopId,
        userId: args.userId,
        customerId: args.customerId,
        offerId: offer.id,
        type: "STAMP",
        billAmount: bill,
        note,
        countVisit: i === 0,
        billSkipsWait: billFresh,
      });
      given.push({
        requestId: result.requestId,
        offerId: offer.id,
        offerTitle: offer.title,
        offerTitleGu: offer.titleGu,
        totalStamps: offer.totalStamps,
        card: result.card,
        wins: result.wins,
        scratchCards: result.scratchCards,
        drawTickets: result.drawTickets,
      });
    }
    if (bill) await redis.set(billKey(args.shopId, args.customerId, bill), "1", "EX", BILL_REUSE_SECONDS);
    return given;
  } finally {
    await redis.del(lock);
  }
}

/** For the number screen: staff may use it only when the owner allows it. */
export async function assertPhoneStampAllowed(user: { shopId: string; role: Role }) {
  if (user.role === "SHOP_OWNER") return;
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId }, select: { phoneStampBy: true } });
  if (shop.phoneStampBy !== "OWNER_AND_STAFF") {
    throw new HttpError(403, "Only the shop owner can give stamps by mobile number", "PHONE_STAMP_OWNER_ONLY");
  }
}
