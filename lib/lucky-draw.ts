import "server-only";
import { randomInt } from "node:crypto";
import type { LuckyDraw, LuckyDrawPrize, Prisma, Shop } from "@prisma/client";
import { prisma } from "./db";
import { rateLimit } from "./redis";
import { HttpError } from "./http";
import {
  autoArchiveAt,
  isArchived,
  luckyDrawStatus,
  prizeText,
  ticketsForBill,
  type DrawPrizeInput,
  type LuckyDrawInput,
  type LuckyDrawStatus,
} from "./lucky-draw-input";
import { APP_TIMEZONE, startOfTodayInTz } from "./time";
import { announceWin, createWin } from "./wins";
import { maskPhone } from "./phone";
import type { DrawTicketsGiven, PublicLuckyDraw } from "./types";

/**
 * Lucky draws: for a few days, each bill typed at the counter earns numbered tickets and adds to
 * the draw's turnover (which only the owner sees). When it ends the owner draws tickets for the
 * prizes they set: cash or items, one or more winners each. This is separate from scratch cards: tickets have no prize of their own.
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
    oneWinPerCustomer: body.oneWinPerCustomer,
    drawNeedsTarget: body.drawNeedsTarget,
  };
}

/** The prize rows to store, ranked in the order the owner listed them. */
export function prizeRows(prizes: DrawPrizeInput[]) {
  return prizes.map((p, i) => ({
    rank: i + 1,
    kind: p.kind,
    amount: p.kind === "CASH" ? (p.amount ?? null) : null,
    title: p.title || null,
    titleGu: p.titleGu || null,
    imageUrl: p.imageUrl || null,
    quantity: p.quantity,
  }));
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
  const won = await tx.luckyDrawWinner.count({ where: { ticket: { bill: { requestId: { in: requestIds } } } } });
  if (won) throw new HttpError(409, "This bill's ticket won a lucky draw, so it can't be undone.", "TICKET_DRAWN");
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

function prizeOut(p: LuckyDrawPrize) {
  return { id: p.id, rank: p.rank, kind: p.kind as "CASH" | "ITEM", amount: p.amount, title: p.title, titleGu: p.titleGu, imageUrl: p.imageUrl, quantity: p.quantity };
}

/** What customers may see of a draw. The turnover target never leaves the server for them. */
function open(d: LuckyDraw & { prizes: LuckyDrawPrize[] }) {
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
    prizes: [...d.prizes].sort((a, b) => a.rank - b.rank).map(prizeOut),
  };
}

const drawInclude = { prizes: true } as const;
const winnerInclude = {
  customer: { select: { name: true, phone: true } },
  ticket: { select: { number: true } },
} as const;

/** The owner's list, newest first, with totals and the winners once drawn. */
export async function luckyDrawAdminList(shopId: string) {
  const list = await prisma.luckyDraw.findMany({ where: { shopId }, include: drawInclude, orderBy: { startsAt: "desc" }, take: 100 });
  const ids = list.map((d) => d.id);
  const [sums, winners] = await Promise.all([
    totals(ids),
    ids.length ? prisma.luckyDrawWinner.findMany({ where: { drawId: { in: ids } }, include: winnerInclude, orderBy: { revealOrder: "asc" } }) : [],
  ]);
  const winIds = winners.map((w) => w.winId);
  const wins = winIds.length ? await prisma.win.findMany({ where: { id: { in: winIds } }, select: { id: true, claimCode: true, status: true } }) : [];
  return list.map((d) => ({
    ...open(d),
    targetAmount: d.targetAmount,
    drawNeedsTarget: d.drawNeedsTarget,
    oneWinPerCustomer: d.oneWinPerCustomer,
    status: luckyDrawStatus(d) as LuckyDrawStatus,
    drawnAt: d.drawnAt?.toISOString() ?? null,
    archived: isArchived(d),
    /** When it goes to the archive on its own (shown on drawn draws). */
    autoArchiveAt: d.archivedAt ? null : (autoArchiveAt(d)?.toISOString() ?? null),
    ...sums.get(d.id)!,
    winners: winners
      .filter((w) => w.drawId === d.id)
      .map((w) => {
        const win = wins.find((x) => x.id === w.winId);
        return {
          prizeId: w.prizeId,
          revealOrder: w.revealOrder,
          name: w.customer.name,
          phone: w.customer.phone,
          maskedPhone: maskPhone(w.customer.phone),
          ticketNo: w.ticket.number,
          claimCode: win?.claimCode ?? null,
          claimed: win?.status === "REDEEMED",
        };
      }),
  }));
}

export type LuckyDrawAdminItem = Awaited<ReturnType<typeof luckyDrawAdminList>>[number];

export async function findLuckyDraw(shopId: string, id: string) {
  const d = await prisma.luckyDraw.findFirst({ where: { id, shopId } });
  if (!d) throw new HttpError(404, "Lucky draw not found", "NOT_FOUND");
  return d;
}

/** A fair shuffle with the system's secure random numbers. */
function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/**
 * Matches shuffled tickets to the prize places, top prize first. With one win per customer a
 * customer's later tickets are skipped. The real draw and the practice draw both use this.
 */
function pickWinners<T extends { customerId: string }>(prizes: LuckyDrawPrize[], tickets: T[], oneWinPerCustomer: boolean) {
  const slots = [...prizes].sort((a, b) => a.rank - b.rank).flatMap((p) => Array.from({ length: p.quantity }, () => p));
  const picks: { prize: LuckyDrawPrize; ticket: T }[] = [];
  const won = new Set<string>();
  for (const ticket of shuffle([...tickets])) {
    if (picks.length === slots.length) break;
    if (oneWinPerCustomer && won.has(ticket.customerId)) continue;
    won.add(ticket.customerId);
    picks.push({ prize: slots[picks.length]!, ticket });
  }
  return picks;
}

/**
 * Draws the winners, once the draw has ended: every ticket has the same chance, the top prize is
 * drawn first, and (if set) a customer wins only once. When there are fewer tickets or customers
 * than prizes, the lower prizes stay without a winner. The result is stored before anything shows
 * it, so the draw show only replays it.
 */
export async function runLuckyDraw(shopId: string, id: string) {
  const d = await findLuckyDraw(shopId, id);
  const status = luckyDrawStatus(d);
  if (status === "drawn") throw new HttpError(409, "The winners were already drawn", "DRAW_DONE");
  if (status !== "ended") throw new HttpError(409, "The draw opens when the lucky draw ends", "DRAW_NOT_ENDED");
  if (d.drawNeedsTarget && d.targetAmount) {
    const sum = await prisma.luckyDrawBill.aggregate({ where: { drawId: d.id }, _sum: { amount: true } });
    if ((sum._sum.amount ?? 0) < d.targetAmount) throw new HttpError(409, "The turnover target wasn't reached, so there is no draw", "DRAW_TARGET_MISSED");
  }

  const winIds = await prisma.$transaction(
    async (tx) => {
      // Only one draw can win the race to set drawnAt.
      const claimed = await tx.luckyDraw.updateMany({ where: { id: d.id, drawnAt: null }, data: { drawnAt: new Date() } });
      if (claimed.count === 0) throw new HttpError(409, "The winners were already drawn", "DRAW_DONE");
      const [prizes, tickets] = await Promise.all([
        tx.luckyDrawPrize.findMany({ where: { drawId: d.id }, orderBy: { rank: "asc" } }),
        tx.luckyDrawTicket.findMany({ where: { drawId: d.id }, select: { id: true, customerId: true } }),
      ]);
      if (!tickets.length) throw new HttpError(409, "No tickets were given in this lucky draw", "DRAW_NO_TICKETS");
      if (!prizes.length) throw new HttpError(409, "Add a prize first", "DRAW_NO_PRIZES");

      const picks = pickWinners(prizes, tickets, d.oneWinPerCustomer);

      const ids: string[] = [];
      for (const [i, pick] of picks.entries()) {
        const win = await createWin(tx, {
          shopId,
          customerId: pick.ticket.customerId,
          source: "LUCKY_DRAW",
          sourceId: pick.ticket.id,
          rewardTitle: prizeText(prizeOut(pick.prize), "en"),
          imageUrl: pick.prize.imageUrl,
          expiryDays: null,
        });
        await tx.luckyDrawWinner.create({
          data: {
            drawId: d.id,
            prizeId: pick.prize.id,
            ticketId: pick.ticket.id,
            customerId: pick.ticket.customerId,
            winId: win.id,
            // The show goes from the smallest prize up to the top prize.
            revealOrder: picks.length - i,
          },
        });
        ids.push(win.id);
      }
      return ids;
    },
    { timeout: 20_000 },
  );
  for (const winId of winIds) await announceWin("win.created", winId);
}

// ─── Practice draw ───────────────────────────────────────────────────────

/** Sample tickets for a practice before any bill: in memory only. */
const SAMPLE_TICKETS = 50;
const PRACTICE_PER_HOUR = 20;

export type PracticeCheckState = "ok" | "todo" | "warn" | "fail";
export interface PracticeCheck {
  key: "ended" | "tickets" | "prizes" | "target" | "people" | "billRequired";
  state: PracticeCheckState;
  params: Record<string, string | number>;
}

/**
 * A rehearsal of the draw: the same winner rules and the same draw show, but nothing is saved, no
 * win is made and no customer hears of it. Winners appear as sample customers ("name" carries the
 * sample number), and the real draw picks again from scratch. With no tickets yet it uses sample
 * tickets, so the owner can try the show before the draw starts.
 */
export async function practiceLuckyDraw(shopId: string, id: string) {
  const d = await prisma.luckyDraw.findFirst({ where: { id, shopId }, include: { prizes: true, shop: { select: { pinBillRequired: true } } } });
  if (!d) throw new HttpError(404, "Lucky draw not found", "NOT_FOUND");
  if (d.drawnAt) throw new HttpError(409, "The winners were already drawn", "DRAW_DONE");
  if (await rateLimit(`drawpractice:${shopId}`, PRACTICE_PER_HOUR, 3600)) {
    throw new HttpError(429, "That's a lot of practice draws. Try again in a while.", "PRACTICE_TOO_MANY");
  }

  const status = luckyDrawStatus(d);
  const ended = status === "ended";
  const sum = (await totals([d.id])).get(d.id)!;
  const places = d.prizes.reduce((n, p) => n + p.quantity, 0);
  const checks: PracticeCheck[] = [
    { key: "ended", state: ended ? "ok" : "todo", params: { date: localDay(new Date(d.endsAt.getTime() - 1)) } },
    { key: "tickets", state: sum.tickets ? "ok" : ended ? "fail" : "todo", params: { tickets: sum.tickets, customers: sum.customers } },
    { key: "prizes", state: places ? "ok" : "fail", params: { prizes: d.prizes.length, winners: places } },
  ];
  if (d.drawNeedsTarget && d.targetAmount) {
    const reached = sum.turnover >= d.targetAmount;
    checks.push({ key: "target", state: reached ? "ok" : ended ? "fail" : "todo", params: { turnover: sum.turnover, target: d.targetAmount } });
  }
  if (d.oneWinPerCustomer && places && sum.tickets && sum.customers < places) {
    checks.push({ key: "people", state: "warn", params: { customers: sum.customers, winners: places } });
  }
  checks.push({ key: "billRequired", state: d.shop.pinBillRequired ? "ok" : "warn", params: {} });

  const real = await prisma.luckyDrawTicket.findMany({ where: { drawId: d.id }, select: { id: true, customerId: true, number: true } });
  const sample = real.length === 0;
  const tickets = sample
    ? Array.from({ length: SAMPLE_TICKETS }, (_, i) => ({ id: `sample-${i + 1}`, customerId: `sample-${i + 1}`, number: i + 1 }))
    : real;
  const picks = pickWinners(d.prizes, tickets, d.oneWinPerCustomer);

  // Sample customer numbers: 1 for the first winner revealed, and the same number for the same person.
  const revealOrder = (i: number) => picks.length - i;
  const order = picks.map((p, i) => ({ ...p, revealOrder: revealOrder(i) })).sort((a, b) => a.revealOrder - b.revealOrder);
  const sampleNo = new Map<string, number>();
  for (const p of order) if (!sampleNo.has(p.ticket.customerId)) sampleNo.set(p.ticket.customerId, sampleNo.size + 1);

  const draw = {
    ...open(d),
    targetAmount: d.targetAmount,
    drawNeedsTarget: d.drawNeedsTarget,
    oneWinPerCustomer: d.oneWinPerCustomer,
    status: "drawn" as LuckyDrawStatus,
    drawnAt: null,
    archived: false,
    autoArchiveAt: null,
    ...sum,
    tickets: sample ? SAMPLE_TICKETS : sum.tickets,
    winners: order.map((p) => ({
      prizeId: p.prize.id,
      revealOrder: p.revealOrder,
      name: String(sampleNo.get(p.ticket.customerId)),
      phone: "",
      maskedPhone: "00•••••000",
      ticketNo: p.ticket.number,
      claimCode: null,
      claimed: false,
    })),
  } satisfies LuckyDrawAdminItem;
  return { draw, checks, sample };
}

export type PracticeDraw = Awaited<ReturnType<typeof practiceLuckyDraw>>;

/**
 * Draws a customer should see: running and upcoming ones, ended ones for a week, and drawn ones
 * with their winners until the draw goes to the archive (15 days after the draw, or when the owner
 * archives it).
 */
export async function publicLuckyDraws(shop: Shop, customerId: string | null): Promise<PublicLuckyDraw[]> {
  if (!luckyDrawOn(shop)) return [];
  const now = Date.now();
  const list = (
    await prisma.luckyDraw.findMany({
      where: { shopId: shop.id, archivedAt: null, OR: [{ endsAt: { gt: new Date(now - SHOW_ENDED_MS) } }, { drawnAt: { not: null } }] },
      include: drawInclude,
      orderBy: { startsAt: "asc" },
      take: 50,
    })
  ).filter((d) => !isArchived(d, now));
  if (!list.length) return [];
  const ids = list.map((d) => d.id);
  const [mine, winners] = await Promise.all([
    customerId
      ? prisma.luckyDrawTicket.findMany({ where: { customerId, drawId: { in: ids } }, orderBy: { number: "asc" }, select: { drawId: true, number: true } })
      : [],
    prisma.luckyDrawWinner.findMany({ where: { drawId: { in: ids } }, include: winnerInclude, orderBy: { revealOrder: "desc" } }),
  ]);
  return list.map((d) => ({
    ...open(d),
    // Stopped early: the customer sees the day it really ended.
    ...(d.stoppedAt ? { endDate: localDay(d.stoppedAt) } : {}),
    status: luckyDrawStatus(d, now),
    myTickets: mine.filter((m) => m.drawId === d.id).map((m) => m.number),
    winners: winners
      .filter((w) => w.drawId === d.id)
      .map((w) => ({
        prizeId: w.prizeId,
        firstName: w.customer.name.trim().split(/\s+/)[0] ?? "",
        ticketNo: w.ticket.number,
        mine: w.customerId === customerId,
      })),
  }));
}
