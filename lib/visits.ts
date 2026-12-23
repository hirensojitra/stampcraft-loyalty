import "server-only";
import type { CounterVisit } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { redis } from "./redis";
import { channels, publish } from "./realtime";
import { offerStatuses } from "./counter-pin";
import { billIsFresh, billOf, canStampWith, checkStampRules, giveStamps, markBillUsed, oncePerCustomer, type GiveStampsArgs, type GivenStamp } from "./give-stamps";
import { grantScratchCards } from "./scratch";
import { recordDrawBill, removeDrawBills } from "./lucky-draw";
import { manualAward, reverseRequest, UNDO_WINDOW_MS } from "./stamps";
import { announceWin } from "./wins";
import type { DrawTicketsGiven } from "./types";

/**
 * Counter visits. Staff type the PIN (or the mobile number) and the bill; then:
 *  - "cards":    staff picked the card(s) (one ready card, every ready card, or the owner skipping rules);
 *  - "choose":   the customer picks the card on their phone, when one bill can stamp one card and two
 *                or more are ready. After 12 hours the card closest to its reward (in %) gets it, the
 *                older offer on a tie. A new bill settles an open choice first, so there's never two;
 *  - "billOnly": no card can take a stamp, but the bill still counts: the visit, its scratch card and
 *                its lucky-draw tickets.
 * A card waiting out its stamp rule is ready when the bill is above the rule's "no wait" amount.
 */

export const CHOICE_HOURS = 12;

export type VisitMode = "cards" | "choose" | "billOnly";

export interface VisitArgs extends GiveStampsArgs {
  mode: VisitMode;
}

/** What a visit will do, worked out before anything is written. */
export type VisitPlan = { type: "cards"; offerIds: string[] } | { type: "choice"; offerIds: string[] } | { type: "bill" };

export interface VisitInfo {
  id: string;
  kind: "BILL" | "CHOICE";
  /** CHOICE: the cards the customer picks from. */
  offerIds: string[];
  /** CHOICE: when the stamp goes on by itself. */
  until: string | null;
  scratchCards: number;
  drawTickets: DrawTicketsGiven[];
}

export interface VisitDone {
  customerName: string;
  stamps: GivenStamp[];
  visit: VisitInfo | null;
}

/** Checks the rules and decides what the visit does. Settle open choices before calling it. */
export async function planVisit(args: VisitArgs): Promise<VisitPlan> {
  if (args.mode === "cards") {
    await checkStampRules(args);
    return { type: "cards", offerIds: [...new Set(args.offerIds)] };
  }
  if (args.overrideReason != null) throw new HttpError(400, "Choose the card when skipping the rules", "CHOOSE_CARD");
  const shop = await prisma.shop.findUniqueOrThrow({
    where: { id: args.shopId },
    select: { stampEnabled: true, pinBillRequired: true, stampsPerBill: true, phoneStampBy: true },
  });
  if (!shop.stampEnabled) throw new HttpError(409, "This shop isn't giving stamps right now", "STAMPS_OFF");
  if (args.method === "PHONE" && args.role === "STAFF" && shop.phoneStampBy === "OWNER") {
    throw new HttpError(403, "Only the shop owner can give stamps by mobile number", "PHONE_STAMP_OWNER_ONLY");
  }
  const bill = billOf(args.billAmount);
  if (args.mode === "billOnly") {
    if (!bill) throw new HttpError(400, "Enter the bill amount", "BILL_REQUIRED");
    return { type: "bill" };
  }
  if (shop.pinBillRequired && !bill) throw new HttpError(400, "Enter the bill amount", "BILL_REQUIRED");
  const billFresh = await billIsFresh(args.shopId, args.customerId, bill);
  const ready = (await offerStatuses(args.shopId, args.customerId)).filter((o) => canStampWith(o, bill, billFresh));
  if (ready.length && (shop.stampsPerBill === "ALL" || ready.length === 1)) {
    const offerIds = shop.stampsPerBill === "ALL" ? ready.map((o) => o.id) : [ready[0]!.id];
    await checkStampRules({ ...args, offerIds });
    return { type: "cards", offerIds };
  }
  if (ready.length) return { type: "choice", offerIds: ready.map((o) => o.id) };
  if (bill) return { type: "bill" };
  throw new HttpError(409, "No card can take a stamp right now. Enter the bill to record the visit.", "NONE_READY");
}

/** Does what the plan says. */
export async function runVisit(args: VisitArgs, plan: VisitPlan, customerName: string): Promise<VisitDone> {
  if (plan.type === "cards") {
    return { customerName, stamps: await giveStamps({ ...args, offerIds: plan.offerIds }), visit: null };
  }
  const visit = await oncePerCustomer(args, () => createVisit(args, plan));
  return { customerName, stamps: [], visit };
}

async function createVisit(args: VisitArgs, plan: Exclude<VisitPlan, { type: "cards" }>): Promise<VisitInfo> {
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: args.shopId } });
  const customer = await prisma.customer.findFirstOrThrow({ where: { id: args.customerId, shopId: args.shopId }, select: { phone: true } });
  const bill = billOf(args.billAmount);
  const billFresh = await billIsFresh(args.shopId, args.customerId, bill);
  const choice = plan.type === "choice";
  const until = choice ? new Date(Date.now() + CHOICE_HOURS * 3600 * 1000) : null;

  const result = await prisma.$transaction(async (tx) => {
    const visit = await tx.counterVisit.create({
      data: {
        shopId: args.shopId,
        customerId: args.customerId,
        handledById: args.userId,
        method: args.method,
        kind: choice ? "CHOICE" : "BILL",
        billAmount: bill,
        billSkipsWait: billFresh,
        choiceOfferIds: choice ? plan.offerIds : [],
        choiceUntil: until,
        choiceStatus: choice ? "PENDING" : null,
      },
    });
    await tx.customer.update({ where: { id: args.customerId }, data: { totalVisits: { increment: 1 }, lastVisitAt: new Date() } });
    const scratchCards = await grantScratchCards(tx, { shop, customerId: args.customerId, requestId: visit.id, from: 0, to: 0 });
    const drawTickets = await recordDrawBill(tx, { shop, customerId: args.customerId, requestId: visit.id, billAmount: bill });
    return { visit, scratchCards, drawTickets };
  });
  await markBillUsed(args.shopId, args.customerId, bill);

  const info: VisitInfo = {
    id: result.visit.id,
    kind: choice ? "CHOICE" : "BILL",
    offerIds: choice ? plan.offerIds : [],
    until: until?.toISOString() ?? null,
    scratchCards: result.scratchCards,
    drawTickets: result.drawTickets,
  };
  const event = { type: "visit.recorded" as const, shopId: args.shopId, visit: info };
  await Promise.all([publish(channels.customer(customer.phone), event), publish(channels.shop(args.shopId), event)]);
  return info;
}

// ─── The customer's choice ───────────────────────────────────────────────

/** The customer's open choice at this shop, for their page. */
export async function openChoice(customerId: string) {
  const v = await prisma.counterVisit.findFirst({
    where: { customerId, choiceStatus: "PENDING", reversedAt: null },
    orderBy: { createdAt: "desc" },
  });
  return v ? { visitId: v.id, offerIds: v.choiceOfferIds, until: v.choiceUntil!.toISOString(), billAmount: v.billAmount } : null;
}

/** Puts the visit's stamp on one card: the customer's pick, or the automatic one. */
async function stampChoice(v: CounterVisit, offerId: string, by: "CUSTOMER" | "AUTO") {
  const claimed = await prisma.counterVisit.updateMany({
    where: { id: v.id, choiceStatus: "PENDING", reversedAt: null },
    data: { choiceStatus: by, chosenOfferId: offerId, chosenAt: new Date() },
  });
  if (claimed.count === 0) throw new HttpError(409, "The card for this visit was already chosen", "CHOICE_CLOSED");
  try {
    const result = await manualAward({
      shopId: v.shopId,
      userId: v.handledById,
      customerId: v.customerId,
      offerId,
      type: "STAMP",
      billAmount: v.billAmount,
      note: `${v.method === "PHONE" ? "Phone" : "PIN"} · ${by === "CUSTOMER" ? "customer chose" : "chosen after 12 hours"}`,
      countVisit: false,
      billSkipsWait: v.billSkipsWait,
      laterFor: { billAt: v.createdAt },
    });
    await prisma.counterVisit.update({ where: { id: v.id }, data: { stampRequestId: result.requestId } });
    return result;
  } catch (err) {
    // Open again, so another card (or the customer) can take it.
    await prisma.counterVisit.update({ where: { id: v.id }, data: { choiceStatus: "PENDING", chosenOfferId: null, chosenAt: null } });
    throw err;
  }
}

async function announceChoice(v: Pick<CounterVisit, "id" | "shopId" | "customerId">, status: "CHOSEN" | "REVERSED") {
  const customer = await prisma.customer.findUnique({ where: { id: v.customerId }, select: { phone: true } });
  const event = { type: "visit.updated" as const, shopId: v.shopId, visitId: v.id, status };
  await Promise.all([publish(channels.shop(v.shopId), event), customer ? publish(channels.customer(customer.phone), event) : null]);
}

/** The customer picked the card for their stamp. */
export async function chooseCard(args: { customerId: string; visitId: string; offerId: string }) {
  const v = await prisma.counterVisit.findFirst({ where: { id: args.visitId, customerId: args.customerId, kind: "CHOICE" } });
  if (!v) throw new HttpError(404, "Visit not found", "NOT_FOUND");
  if (v.choiceStatus !== "PENDING" || v.reversedAt) throw new HttpError(409, "The card for this visit was already chosen", "CHOICE_CLOSED");
  if (!v.choiceOfferIds.includes(args.offerId)) throw new HttpError(400, "Choose one of the cards shown", "CHOOSE_CARD");
  const result = await stampChoice(v, args.offerId, "CUSTOMER");
  await announceChoice(v, "CHOSEN");
  return result;
}

/**
 * Picks the card for a choice that wasn't made: the card closest to its reward (in %), the older
 * offer on a tie. Cards that can't take the stamp any more are skipped.
 */
async function autoChoose(v: CounterVisit) {
  const offers = await prisma.offer.findMany({ where: { id: { in: v.choiceOfferIds }, shopId: v.shopId, isActive: true } });
  const cards = await prisma.customerCard.findMany({ where: { customerId: v.customerId, offerId: { in: offers.map((o) => o.id) } } });
  const progress = (offerId: string, total: number) => (cards.find((c) => c.offerId === offerId)?.currentStamps ?? 0) / Math.max(1, total);
  const order = offers.sort((a, b) => progress(b.id, b.totalStamps) - progress(a.id, a.totalStamps) || a.createdAt.getTime() - b.createdAt.getTime());
  for (const offer of order) {
    try {
      await stampChoice(v, offer.id, "AUTO");
      await announceChoice(v, "CHOSEN");
      return;
    } catch (err) {
      if (err instanceof HttpError && err.code === "CHOICE_CLOSED") return;
      if (!(err instanceof HttpError)) throw err;
    }
  }
  // No card could take it (offers turned off): the visit and its bill still count.
  await prisma.counterVisit.updateMany({ where: { id: v.id, choiceStatus: "PENDING" }, data: { choiceStatus: "LAPSED" } });
  await announceChoice(v, "CHOSEN");
}

/** A new visit for this customer: their open choice gets its stamp first. */
export async function settleChoicesNow(customerId: string) {
  const open = await prisma.counterVisit.findMany({ where: { customerId, choiceStatus: "PENDING", reversedAt: null } });
  for (const v of open) await autoChoose(v);
}

/**
 * Choices past their 12 hours get their stamp. Runs on page loads (the customer's page, the
 * counter), at most once a minute across the app.
 */
export async function settleDueChoices(customerId?: string) {
  if (!customerId && (await redis.set("visits:sweep", "1", "EX", 60, "NX")) !== "OK") return;
  const due = await prisma.counterVisit.findMany({
    where: { choiceStatus: "PENDING", reversedAt: null, choiceUntil: { lte: new Date() }, ...(customerId ? { customerId } : {}) },
    take: 50,
  });
  for (const v of due) {
    try {
      await autoChoose(v);
    } catch (err) {
      console.error("[visits] automatic card choice failed", err);
    }
  }
}

// ─── Undo ────────────────────────────────────────────────────────────────

/**
 * Undoes a counter visit (staff: their own, within a minute; the owner: any time): its stamp if
 * the card was chosen, the visit count, its scratch card and its lucky-draw tickets.
 */
export async function reverseVisit(args: { visitId: string; shopId: string; userId: string; role: "SUPER_ADMIN" | "SHOP_OWNER" | "STAFF" }) {
  const v = await prisma.counterVisit.findFirst({ where: { id: args.visitId, shopId: args.shopId } });
  if (!v) throw new HttpError(404, "Visit not found", "NOT_FOUND");
  if (v.reversedAt) throw new HttpError(409, "This was already undone", "ALREADY_HANDLED");
  const isOwner = args.role === "SHOP_OWNER";
  if (!isOwner && (Date.now() - v.createdAt.getTime() > UNDO_WINDOW_MS || v.handledById !== args.userId)) {
    throw new HttpError(403, "It's too late to undo this here. Ask the owner to reverse it.", "UNDO_EXPIRED");
  }
  const drawn = await prisma.luckyDrawWinner.count({ where: { ticket: { bill: { requestId: v.id } } } });
  if (drawn) throw new HttpError(409, "This bill's ticket won a lucky draw, so it can't be undone.", "TICKET_DRAWN");
  const wins = await prisma.win.findMany({ where: { requestId: v.id, status: { not: "CANCELLED" } } });
  if (wins.some((w) => w.status === "REDEEMED")) {
    throw new HttpError(409, "A reward from this stamp was already handed over. Undo that first.", "REWARD_HANDED_OVER");
  }

  // The chosen card's stamp first (it has its own checks: a card that moved on can't be reversed).
  if (v.stampRequestId) {
    const stamp = await prisma.stampRequest.findUnique({ where: { id: v.stampRequestId }, select: { status: true } });
    if (stamp?.status === "APPROVED") await reverseRequest({ requestId: v.stampRequestId, shopId: args.shopId, userId: args.userId, role: args.role, allowed: true });
  }

  const cards = await prisma.scratchCard.findMany({ where: { requestId: v.id } });
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.counterVisit.updateMany({
      where: { id: v.id, reversedAt: null, choiceStatus: v.choiceStatus },
      data: { reversedAt: new Date(), reversedById: args.userId, ...(v.choiceStatus === "PENDING" ? { choiceStatus: "CANCELLED" } : {}) },
    });
    if (claimed.count === 0) throw new HttpError(409, "This visit just changed. Try again.", "RETRY");
    if (wins.length) {
      await tx.win.updateMany({ where: { id: { in: wins.map((w) => w.id) }, status: { in: ["PENDING", "EXPIRED"] } }, data: { status: "CANCELLED" } });
    }
    for (const c of cards) {
      if (!c.scratchedAt && c.prizeId) {
        await tx.scratchPrize.updateMany({ where: { id: c.prizeId, stock: { not: null } }, data: { stock: { increment: 1 } } });
      }
    }
    if (cards.length) await tx.scratchCard.deleteMany({ where: { id: { in: cards.map((c) => c.id) } } });
    await removeDrawBills(tx, [v.id]);
    await tx.customer.updateMany({ where: { id: v.customerId, totalVisits: { gt: 0 } }, data: { totalVisits: { decrement: 1 } } });
    const [stamp, visit] = await Promise.all([
      tx.stampRequest.findFirst({ where: { customerId: v.customerId, type: "STAMP", status: "APPROVED" }, orderBy: { handledAt: "desc" }, select: { handledAt: true } }),
      tx.counterVisit.findFirst({ where: { customerId: v.customerId, reversedAt: null }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    ]);
    const last = [stamp?.handledAt, visit?.createdAt].filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    await tx.customer.update({ where: { id: v.customerId }, data: { lastVisitAt: last } });
  });
  await Promise.all(wins.map((w) => announceWin("win.updated", w.id)));
  await announceChoice(v, "REVERSED");
  return { status: "REVERSED" as const };
}
