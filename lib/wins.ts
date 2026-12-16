import "server-only";
import { randomInt } from "node:crypto";
import type { Prisma, Win } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { channels, publish } from "./realtime";
import type { PublicWinner, ShopWinItem, WinItem } from "./types";

/** How long the person who marked a reward as redeemed can undo it. Owners can always. */
export const WIN_UNDO_MS = 60 * 1000;

// No 0/O, 1/I/L: easy to read out at the counter.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;

export function newClaimCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

/** What a customer types or staff read out: letters and digits only, upper case. */
export const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function toWinItem(win: Win): WinItem {
  const expired = win.status === "PENDING" && win.expiresAt && win.expiresAt.getTime() < Date.now();
  return {
    id: win.id,
    shopId: win.shopId,
    source: win.source,
    rewardTitle: win.rewardTitle,
    imageUrl: win.imageUrl,
    claimCode: win.claimCode,
    status: expired ? "EXPIRED" : win.status,
    wonAt: win.wonAt.toISOString(),
    expiresAt: win.expiresAt?.toISOString() ?? null,
    redeemedAt: win.redeemedAt?.toISOString() ?? null,
  };
}

type WinWithPeople = Win & { customer: { id: string; name: string; phone: string }; redeemedBy: { name: string } | null };

export const shopWinInclude = {
  customer: { select: { id: true, name: true, phone: true } },
  redeemedBy: { select: { name: true } },
} as const;

export function toShopWinItem(win: WinWithPeople, viewer: { userId: string; role: string }): ShopWinItem {
  const item = toWinItem(win);
  let undoUntil: string | null = null;
  if (win.status === "REDEEMED" && win.redeemedAt) {
    if (viewer.role === "SHOP_OWNER") undoUntil = new Date(8.64e15).toISOString();
    else if (win.redeemedById === viewer.userId && Date.now() - win.redeemedAt.getTime() < WIN_UNDO_MS) {
      undoUntil = new Date(win.redeemedAt.getTime() + WIN_UNDO_MS).toISOString();
    }
  }
  return { ...item, customer: win.customer, redeemedBy: win.redeemedBy?.name ?? null, undoUntil };
}

/** Marks rewards past their claim-by date as expired. */
export async function expireWins(where: Prisma.WinWhereInput): Promise<void> {
  await prisma.win.updateMany({ where: { ...where, status: "PENDING", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
}

/** Creates a win with a fresh claim code, inside the caller's transaction. */
export async function createWin(
  tx: Prisma.TransactionClient,
  data: Omit<Prisma.WinUncheckedCreateInput, "claimCode" | "expiresAt"> & { expiryDays: number | null },
): Promise<Win> {
  const { expiryDays, ...rest } = data;
  let claimCode = newClaimCode();
  for (let i = 0; i < 5 && (await tx.win.findUnique({ where: { claimCode }, select: { id: true } })); i++) claimCode = newClaimCode();
  return tx.win.create({
    data: {
      ...rest,
      claimCode,
      expiresAt: expiryDays ? new Date(Date.now() + expiryDays * 24 * 3600 * 1000) : null,
    },
  });
}

/** Tells the customer's phone and the counter screens. */
export async function announceWin(type: "win.created" | "win.updated", winId: string): Promise<void> {
  const win = await prisma.win.findUnique({ where: { id: winId }, include: shopWinInclude });
  if (!win) return;
  const item = toWinItem(win);
  await publish(channels.customer(win.customer.phone), { type, shopId: win.shopId, win: item });
  await publish(channels.shop(win.shopId), {
    type,
    shopId: win.shopId,
    win: { ...item, customer: win.customer, redeemedBy: win.redeemedBy?.name ?? null, undoUntil: null } as ShopWinItem,
  });
}

/** Hands a reward over at the counter. Works once only: a code can't be used twice. */
export async function redeemWin(args: { shopId: string; userId: string; winId?: string; code?: string }) {
  const where = args.winId ? { id: args.winId, shopId: args.shopId } : { claimCode: normalizeCode(args.code ?? ""), shopId: args.shopId };
  const win = await prisma.win.findFirst({ where });
  if (!win) throw new HttpError(404, "No reward with this code at this shop", "WIN_NOT_FOUND");
  if (win.status === "REDEEMED") throw new HttpError(409, "This reward was already handed over", "ALREADY_REDEEMED");
  if (win.status === "CANCELLED") throw new HttpError(409, "This reward was cancelled", "CANCELLED");
  if (win.status === "EXPIRED" || (win.expiresAt && win.expiresAt.getTime() < Date.now())) {
    await expireWins({ id: win.id });
    throw new HttpError(409, "This reward has expired", "WIN_EXPIRED");
  }
  const claimed = await prisma.win.updateMany({
    where: { id: win.id, status: "PENDING" },
    data: { status: "REDEEMED", redeemedAt: new Date(), redeemedById: args.userId },
  });
  if (claimed.count === 0) throw new HttpError(409, "This reward was already handed over", "ALREADY_REDEEMED");
  await announceWin("win.updated", win.id);
  return win.id;
}

/** Undoes "Mark as redeemed": the person who did it within a minute, or the owner any time. */
export async function unredeemWin(args: { shopId: string; userId: string; role: string; winId: string }) {
  const win = await prisma.win.findFirst({ where: { id: args.winId, shopId: args.shopId } });
  if (!win) throw new HttpError(404, "Reward not found", "NOT_FOUND");
  if (win.status !== "REDEEMED" || !win.redeemedAt) throw new HttpError(409, "This reward isn't marked as redeemed", "NOT_REDEEMED");
  const own = win.redeemedById === args.userId && Date.now() - win.redeemedAt.getTime() < WIN_UNDO_MS;
  if (args.role !== "SHOP_OWNER" && !own) {
    throw new HttpError(403, "It's too late to undo this here. Ask the owner.", "UNDO_EXPIRED");
  }
  const res = await prisma.win.updateMany({
    where: { id: win.id, status: "REDEEMED", redeemedAt: win.redeemedAt },
    data: { status: "PENDING", redeemedAt: null, redeemedById: null },
  });
  if (res.count === 0) throw new HttpError(409, "This reward just changed. Try again.", "RETRY");
  await announceWin("win.updated", win.id);
}

/** Recent winners for the customer page: first names only, never phone numbers. */
export async function recentWinners(shopId: string): Promise<PublicWinner[]> {
  const rows = await prisma.win.findMany({
    where: { shopId, status: { in: ["PENDING", "REDEEMED"] }, wonAt: { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) } },
    orderBy: { wonAt: "desc" },
    take: 12,
    include: { customer: { select: { name: true } } },
  });
  return rows.map((w) => ({
    id: w.id,
    firstName: w.customer.name.trim().split(/\s+/)[0] ?? "",
    rewardTitle: w.rewardTitle,
    source: w.source,
    wonAt: w.wonAt.toISOString(),
  }));
}
