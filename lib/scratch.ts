import "server-only";
import { randomInt } from "node:crypto";
import type { Prisma, Shop } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { announceWin, createWin, toWinItem } from "./wins";
import type { ScratchResult } from "./types";

export const scratchOn = (shop: Pick<Shop, "scratchEnabled" | "scratchAllowed" | "stampEnabled">) =>
  shop.scratchEnabled && shop.scratchAllowed && shop.stampEnabled;

const PERIOD_MS = { day: 24 * 3600 * 1000, week: 7 * 24 * 3600 * 1000 } as const;

/**
 * Picks the outcome of a new card on the server. Each prize has a chance in percent;
 * whatever is left is "Better luck next time". A prize out of stock can't be won.
 */
async function pickPrize(tx: Prisma.TransactionClient, shopId: string) {
  const prizes = await tx.scratchPrize.findMany({
    where: { shopId, isActive: true, chance: { gt: 0 }, OR: [{ stock: null }, { stock: { gt: 0 } }] },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  // Draw in hundredths of a percent.
  const roll = randomInt(10_000);
  let edge = 0;
  for (const prize of prizes) {
    edge += Math.round(prize.chance * 100);
    if (roll < edge) {
      if (prize.stock != null) {
        const took = await tx.scratchPrize.updateMany({ where: { id: prize.id, stock: { gt: 0 } }, data: { stock: { decrement: 1 } } });
        if (took.count === 0) return null;
      }
      return prize;
    }
  }
  return null;
}

/**
 * Cards for an approved stamp: one for the visit (within the shop's limit) and a bonus
 * for each stamp count in the shop's list that this stamp reached.
 */
export async function grantScratchCards(
  tx: Prisma.TransactionClient,
  args: {
    shop: Shop;
    customerId: string;
    /** The stamp, or the counter visit, that gave the cards (undoing it takes them back). */
    requestId: string;
    from: number;
    to: number;
    /** false: no card for the visit (the visit already got one). */
    visit?: boolean;
  },
): Promise<number> {
  const { shop, customerId, requestId } = args;
  if (!scratchOn(shop)) return 0;
  const reasons: ("visit" | "bonus")[] = [];
  if (shop.scratchPerVisit && args.visit !== false) {
    let allowed = true;
    if (shop.scratchLimitCount > 0) {
      const period = PERIOD_MS[shop.scratchLimitPeriod === "week" ? "week" : "day"];
      const recent = await tx.scratchCard.count({
        where: { shopId: shop.id, customerId, reason: "visit", createdAt: { gte: new Date(Date.now() - period) } },
      });
      allowed = recent < shop.scratchLimitCount;
    }
    if (allowed) reasons.push("visit");
  }
  for (const m of shop.scratchMilestones) if (m > args.from && m <= args.to) reasons.push("bonus");

  const expiresAt = new Date(Date.now() + Math.max(1, shop.scratchExpiryHours) * 3600 * 1000);
  for (const reason of reasons) {
    const prize = await pickPrize(tx, shop.id);
    await tx.scratchCard.create({
      data: {
        shopId: shop.id,
        customerId,
        requestId,
        reason,
        prizeId: prize?.id ?? null,
        isWin: Boolean(prize),
        prizeTitle: prize?.title ?? null,
        prizeImageUrl: prize?.imageUrl ?? null,
        expiresAt,
      },
    });
  }
  return reasons.length;
}

/**
 * Marks unscratched cards whose time ran out as expired. A prize with limited stock that
 * was held for such a card goes back into stock.
 */
export async function expireScratchCards(where: { shopId?: string; customerId?: string; id?: string }) {
  const due = await prisma.scratchCard.findMany({
    where: { ...where, scratchedAt: null, expiredAt: null, expiresAt: { lte: new Date() } },
    select: { id: true, prizeId: true },
  });
  for (const card of due) {
    await prisma.$transaction(async (tx) => {
      const marked = await tx.scratchCard.updateMany({ where: { id: card.id, scratchedAt: null, expiredAt: null }, data: { expiredAt: new Date() } });
      if (marked.count && card.prizeId) {
        await tx.scratchPrize.updateMany({ where: { id: card.prizeId, stock: { not: null } }, data: { stock: { increment: 1 } } });
      }
    });
  }
  return due.length;
}

const expiredError = () => new HttpError(410, "This scratch card has expired", "SCRATCH_EXPIRED");

/** The customer scratches a card: reveal the outcome and, for a win, add it to Winners. */
export async function scratchCard(args: { shop: Shop; customerId: string; cardId: string }): Promise<ScratchResult> {
  const card = await prisma.scratchCard.findFirst({ where: { id: args.cardId, shopId: args.shop.id, customerId: args.customerId } });
  if (!card) throw new HttpError(404, "Scratch card not found", "NOT_FOUND");
  if (!card.scratchedAt && (card.expiredAt || (card.expiresAt && card.expiresAt.getTime() <= Date.now()))) {
    await expireScratchCards({ id: card.id });
    throw expiredError();
  }

  const result = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const claimed = await tx.scratchCard.updateMany({
      where: { id: card.id, scratchedAt: null, expiredAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      data: { scratchedAt: now },
    });
    if (claimed.count === 0) {
      // Already scratched (a second tap or another tab): show the same outcome again.
      const done = await tx.scratchCard.findUniqueOrThrow({ where: { id: card.id } });
      if (!done.scratchedAt) throw expiredError();
      const win = done.winId ? await tx.win.findUnique({ where: { id: done.winId } }) : null;
      return { win, fresh: false };
    }
    if (!card.isWin || !card.prizeTitle) return { win: null, fresh: true };
    const win = await createWin(tx, {
      shopId: args.shop.id,
      customerId: args.customerId,
      source: "SCRATCH_CARD",
      sourceId: card.id,
      requestId: card.requestId,
      prizeId: card.prizeId,
      rewardTitle: card.prizeTitle,
      imageUrl: card.prizeImageUrl,
      expiryDays: args.shop.winExpiryDays,
    });
    await tx.scratchCard.update({ where: { id: card.id }, data: { winId: win.id } });
    return { win, fresh: true };
  });

  if (result.win && result.fresh) await announceWin("win.created", result.win.id);
  return {
    id: card.id,
    isWin: card.isWin,
    prizeTitle: card.prizeTitle,
    prizeImageUrl: card.prizeImageUrl,
    win: result.win ? toWinItem(result.win) : null,
  };
}
