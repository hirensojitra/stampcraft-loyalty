import "server-only";
import { randomInt } from "node:crypto";
import type { LuckyDraw, Prisma, Shop } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { luckyDrawStatus, ticketsForBill, type LuckyDrawInput, type LuckyDrawStatus } from "./lucky-draw-input";
import { APP_TIMEZONE, startOfTodayInTz } from "./time";
import { announceWin, createWin } from "./wins";
import type { DrawTicketsGiven, PublicLuckyDraw } from "./types";

/**
 * Lucky draws: for a few days, each bill typed at the counter earns numbered tickets and adds to
 * the draw's turnover (which only the owner sees). When it ends the owner draws one ticket for
 * the prize. This is separate from scratch cards: tickets have no prize of their own.
 */

export const luckyDrawOn = (shop: Pick<Shop, "luckyDrawEnabled" | "luckyDrawAllowed" | "stampEnabled">) =>
  shop.luckyDrawEnabled && shop.luckyDrawAllowed && shop.stampEnabled;

/** The same bill typed again for another card (same customer, same amount, shortly after) counts once. */
const SAME_BILL_MS = 15 * 60 * 1000;
/** Ended draws stay on the customer page this long, so people can see who won. */
const SHOW_ENDED_MS = 7 * 24 * 3600 * 1000;

/** Local midnight at the start of a YYYY-MM-DD day. */
function dayStart(date: string, days = 0) {
  const noon = new Date(`${date}T12:00:00Z`);
  noon.setUTCDate(noon.getUTCDate() + days);
  return startOfTodayInTz(APP_TIMEZONE, noon);
}

/** The YYYY-MM-DD day a moment falls on, in the shop's time zone. */
function localDay(at: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function luckyDrawData(body: LuckyDrawInput) {
  return {
    title: body.title,
    titleGu: body.titleGu || null,
    startsAt: dayStart(body.startDate),
    endsAt: dayStart(body.endDate, 1),
    minBill: body.minBill,
    perAmount: body.perAmount ?? null,
    maxTicketsPerBill: body.maxTicketsPerBill,
    targetAmount: body.targetAmount ?? null,
    prize: body.prize,
    prizeGu: body.prizeGu || null,
    drawNeedsTarget: body.drawNeedsTarget,
  };
}

/**
 * Counts an approved stamp's bill in every running lucky draw and gives its tickets.
 * Returns the ticket numbers given, per draw.
 */
export async function recordDrawBill(
  tx: Prisma.TransactionClient,
  args: { shop: Shop; customerId: string; requestId: string; billAmount: number | null | undefined },
): Promise<DrawTicketsGiven[]> {
  const amount = args.billAmount ?? 0;
  if (amount <= 0 || !luckyDrawOn(args.shop)) return [];
  const now = new Date();
  const running = await tx.luckyDraw.findMany({
    where: { shopId: args.shop.id, startsAt: { lte: now }, endsAt: { gt: now }, stoppedAt: null, drawnAt: null },
  });
  const given: DrawTicketsGiven[] = [];
  for (const d of running) {
    const repeat = await tx.luckyDrawBill.findFirst({
      where: { drawId: d.id, customerId: args.customerId, amount, createdAt: { gt: new Date(now.getTime() - SAME_BILL_MS) } },
      select: { id: true },
    });
    if (repeat) continue;
    const tickets = ticketsForBill(d, amount);
    const bill = await tx.luckyDrawBill.create({ data: { drawId: d.id, customerId: args.customerId, requestId: args.requestId, amount, tickets } });
    if (!tickets) continue;
    const { ticketsIssued } = await tx.luckyDraw.update({ where: { id: d.id }, data: { ticketsIssued: { increment: tickets } }, select: { ticketsIssued: true } });
    const first = ticketsIssued - tickets + 1;
    await tx.luckyDrawTicket.createMany({
      data: Array.from({ length: tickets }, (_, i) => ({ drawId: d.id, billId: bill.id, customerId: args.customerId, number: first + i })),
    });
    given.push({ drawId: d.id, title: d.title, titleGu: d.titleGu, first, last: ticketsIssued });
  }
  return given;
}

/** Undoing a stamp takes its bill and tickets out of every draw, unless one of them already won. */
export async function removeDrawBills(tx: Prisma.TransactionClient, requestIds: string[]) {
  if (!requestIds.length) return;
  const tickets = await tx.luckyDrawTicket.findMany({ where: { bill: { requestId: { in: requestIds } } }, select: { id: true } });
  if (tickets.length && (await tx.luckyDraw.count({ where: { winningTicketId: { in: tickets.map((t) => t.id) } } }))) {
    throw new HttpError(409, "This bill's ticket won a lucky draw, so it can't be undone.", "TICKET_DRAWN");
  }
  await tx.luckyDrawBill.deleteMany({ where: { requestId: { in: requestIds } } });
}

/** Turnover, bills, tickets and customers per draw. */
async function totals(ids: string[]) {
  if (!ids.length) return new Map<string, { turnover: number; bills: number; tickets: number; customers: number }>();
  const [bills, tickets, people] = await Promise.all([
    prisma.luckyDrawBill.groupBy({ by: ["drawId"], where: { drawId: { in: ids } }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.luckyDrawTicket.groupBy({ by: ["drawId"], where: { drawId: { in: ids } }, _count: { _all: true } }),
    prisma.luckyDrawBill.groupBy({ by: ["drawId", "customerId"], where: { drawId: { in: ids } } }),
  ]);
  return new Map(
    ids.map((id) => {
      const b = bills.find((r) => r.drawId === id);
      return [
        id,
        {
          turnover: b?._sum.amount ?? 0,
          bills: b?._count._all ?? 0,
          tickets: tickets.find((r) => r.drawId === id)?._count._all ?? 0,
          customers: people.filter((r) => r.drawId === id).length,
        },
      ];
    }),
  );
}

/** What customers may see of a draw. The turnover target never leaves the server for them. */
function open(d: LuckyDraw) {
  return {
    id: d.id,
    title: d.title,
    titleGu: d.titleGu,
    startDate: localDay(d.startsAt),
    endDate: localDay(new Date(d.endsAt.getTime() - 1)),
    startsAt: d.startsAt.toISOString(),
    endsAt: d.endsAt.toISOString(),
    minBill: d.minBill,
    perAmount: d.perAmount,
    maxTicketsPerBill: d.maxTicketsPerBill,
    prize: d.prize,
    prizeGu: d.prizeGu,
  };
}

/** The owner's list, newest first, with totals and the winner once drawn. */
export async function luckyDrawAdminList(shopId: string) {
  const list = await prisma.luckyDraw.findMany({ where: { shopId }, orderBy: { startsAt: "desc" }, take: 50 });
  const sums = await totals(list.map((d) => d.id));
  const ticketIds = list.flatMap((d) => (d.winningTicketId ? [d.winningTicketId] : []));
  const winIds = list.flatMap((d) => (d.winId ? [d.winId] : []));
  const [winners, wins] = await Promise.all([
    ticketIds.length ? prisma.luckyDrawTicket.findMany({ where: { id: { in: ticketIds } }, include: { customer: { select: { name: true, phone: true } } } }) : [],
    winIds.length ? prisma.win.findMany({ where: { id: { in: winIds } }, select: { id: true, claimCode: true, status: true } }) : [],
  ]);
  return list.map((d) => {
    const ticket = winners.find((w) => w.id === d.winningTicketId);
    const win = wins.find((w) => w.id === d.winId);
    return {
      ...open(d),
      targetAmount: d.targetAmount,
      drawNeedsTarget: d.drawNeedsTarget,
      status: luckyDrawStatus(d) as LuckyDrawStatus,
      ...sums.get(d.id)!,
      winner: ticket
        ? { name: ticket.customer.name, phone: ticket.customer.phone, ticketNo: ticket.number, claimCode: win?.claimCode ?? null, claimed: win?.status === "REDEEMED" }
        : null,
    };
  });
}

export type LuckyDrawAdminItem = Awaited<ReturnType<typeof luckyDrawAdminList>>[number];

export async function findLuckyDraw(shopId: string, id: string) {
  const d = await prisma.luckyDraw.findFirst({ where: { id, shopId } });
  if (!d) throw new HttpError(404, "Lucky draw not found", "NOT_FOUND");
  return d;
}

/** Draws one ticket at random for the prize, once the draw has ended. */
export async function runLuckyDraw(shopId: string, id: string) {
  const d = await findLuckyDraw(shopId, id);
  const status = luckyDrawStatus(d);
  if (status === "drawn") throw new HttpError(409, "The winner was already drawn", "DRAW_DONE");
  if (status !== "ended") throw new HttpError(409, "The draw opens when the lucky draw ends", "DRAW_NOT_ENDED");
  if (d.drawNeedsTarget && d.targetAmount) {
    const sum = await prisma.luckyDrawBill.aggregate({ where: { drawId: d.id }, _sum: { amount: true } });
    if ((sum._sum.amount ?? 0) < d.targetAmount) throw new HttpError(409, "The turnover target wasn't reached, so there is no draw", "DRAW_TARGET_MISSED");
  }
  const count = await prisma.luckyDrawTicket.count({ where: { drawId: d.id } });
  if (!count) throw new HttpError(409, "No tickets were given in this lucky draw", "DRAW_NO_TICKETS");

  const win = await prisma.$transaction(async (tx) => {
    const [ticket] = await tx.luckyDrawTicket.findMany({ where: { drawId: d.id }, orderBy: { number: "asc" }, skip: randomInt(count), take: 1 });
    if (!ticket) throw new HttpError(409, "No tickets were given in this lucky draw", "DRAW_NO_TICKETS");
    // Only one draw can win the race to set drawnAt.
    const claimed = await tx.luckyDraw.updateMany({ where: { id: d.id, drawnAt: null }, data: { drawnAt: new Date(), winningTicketId: ticket.id } });
    if (claimed.count === 0) throw new HttpError(409, "The winner was already drawn", "DRAW_DONE");
    const created = await createWin(tx, {
      shopId,
      customerId: ticket.customerId,
      source: "LUCKY_DRAW",
      sourceId: ticket.id,
      rewardTitle: d.prize,
      expiryDays: null,
    });
    await tx.luckyDraw.update({ where: { id: d.id }, data: { winId: created.id } });
    return created;
  });
  await announceWin("win.created", win.id);
}

/** Draws a customer should see: running ones, upcoming ones, and ended ones for a week after. */
export async function publicLuckyDraws(shop: Shop, customerId: string | null): Promise<PublicLuckyDraw[]> {
  if (!luckyDrawOn(shop)) return [];
  const now = Date.now();
  const list = await prisma.luckyDraw.findMany({
    where: { shopId: shop.id, endsAt: { gt: new Date(now - SHOW_ENDED_MS) } },
    orderBy: { startsAt: "asc" },
  });
  if (!list.length) return [];
  const ids = list.map((d) => d.id);
  const ticketIds = list.flatMap((d) => (d.winningTicketId ? [d.winningTicketId] : []));
  const [mine, winners] = await Promise.all([
    customerId
      ? prisma.luckyDrawTicket.findMany({ where: { customerId, drawId: { in: ids } }, orderBy: { number: "asc" }, select: { drawId: true, number: true } })
      : [],
    ticketIds.length ? prisma.luckyDrawTicket.findMany({ where: { id: { in: ticketIds } }, include: { customer: { select: { name: true } } } }) : [],
  ]);
  return list.map((d) => {
    const ticket = winners.find((w) => w.id === d.winningTicketId);
    return {
      ...open(d),
      // Stopped early: the customer sees the day it really ended.
      ...(d.stoppedAt ? { endDate: localDay(d.stoppedAt) } : {}),
      status: luckyDrawStatus(d, now),
      myTickets: mine.filter((m) => m.drawId === d.id).map((m) => m.number),
      winner: ticket
        ? { firstName: ticket.customer.name.trim().split(/\s+/)[0] ?? "", ticketNo: ticket.number, mine: ticket.customerId === customerId }
        : null,
    };
  });
}
