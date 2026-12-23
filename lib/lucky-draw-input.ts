import { z } from "zod";
import { mediaUrl } from "./validation";

/** Longest a lucky draw can run. */
export const MAX_DRAW_DAYS = 90;
/** Most prizes (rows) and winners in one draw. */
export const MAX_PRIZES = 20;
export const MAX_WINNERS = 50;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

/** One prize row. Cash needs an amount; an item needs a name. */
export const drawPrizeSchema = z
  .object({
    kind: z.enum(["CASH", "ITEM"]),
    amount: z.number().int().min(1).max(10_000_000).nullable().optional(),
    title: z.string().trim().max(80).nullable().optional(),
    titleGu: z.string().trim().max(80).nullable().optional(),
    imageUrl: mediaUrl.optional(),
    quantity: z.number().int().min(1).max(MAX_WINNERS).default(1),
  })
  .refine((p) => p.kind !== "CASH" || p.amount, { message: "Write the cash amount", path: ["amount"] })
  .refine((p) => p.kind !== "ITEM" || (p.title && p.title.length >= 2), { message: "Write the item's name", path: ["title"] });

export type DrawPrizeInput = z.infer<typeof drawPrizeSchema>;

/** A lucky draw as the owner fills it in. Dates are whole days in the shop's time zone, both included. */
export const luckyDrawSchema = z
  .object({
    title: z.string().trim().min(2, "Give the lucky draw a name").max(80),
    titleGu: z.string().trim().max(80).nullable().optional(),
    startDate: day,
    endDate: day,
    minBill: z.number().int().min(1, "The smallest bill must be at least ₹1").max(10_000_000),
    perAmount: z.number().int().min(1).max(10_000_000).nullable().optional(),
    maxTicketsPerBill: z.number().int().min(1).max(50).default(5),
    targetAmount: z.number().int().min(1).max(1_000_000_000).nullable().optional(),
    prizes: z.array(drawPrizeSchema).min(1, "Add at least one prize").max(MAX_PRIZES),
    oneWinPerCustomer: z.boolean().default(true),
    drawNeedsTarget: z.boolean().default(false),
  })
  .refine((c) => c.prizes.reduce((n, p) => n + p.quantity, 0) <= MAX_WINNERS, { message: `At most ${MAX_WINNERS} winners in one draw`, path: ["prizes"] })
  .refine((c) => c.endDate >= c.startDate, { message: "The end date can't be before the start date", path: ["endDate"] })
  .refine((c) => !c.drawNeedsTarget || c.targetAmount, { message: "Set a target first", path: ["drawNeedsTarget"] });

export type LuckyDrawInput = z.infer<typeof luckyDrawSchema>;

/** Tickets one bill earns. */
export function ticketsForBill(c: { minBill: number; perAmount: number | null; maxTicketsPerBill: number }, amount: number) {
  if (amount < c.minBill) return 0;
  if (!c.perAmount) return 1;
  return Math.max(1, Math.min(c.maxTicketsPerBill, Math.floor(amount / c.perAmount)));
}

export type LuckyDrawStatus = "upcoming" | "running" | "ended" | "drawn";

export function luckyDrawStatus(
  c: { startsAt: Date | string; endsAt: Date | string; stoppedAt: Date | string | null; drawnAt: Date | string | null },
  now = Date.now(),
): LuckyDrawStatus {
  if (c.drawnAt) return "drawn";
  if (c.stoppedAt || new Date(c.endsAt).getTime() <= now) return "ended";
  if (new Date(c.startsAt).getTime() > now) return "upcoming";
  return "running";
}

/** A drawn lucky draw goes to the archive on its own this many days after the winners were drawn. */
export const AUTO_ARCHIVE_DAYS = 15;
const AUTO_ARCHIVE_MS = AUTO_ARCHIVE_DAYS * 24 * 3600 * 1000;

/** When a draw goes (or went) to the archive on its own; null when it never will. */
export function autoArchiveAt(c: { drawnAt: Date | string | null; keepShown: boolean }): Date | null {
  return c.drawnAt && !c.keepShown ? new Date(new Date(c.drawnAt).getTime() + AUTO_ARCHIVE_MS) : null;
}

/** Archived by the owner, or 15 days after its winners were drawn (unless brought back). */
export function isArchived(c: { archivedAt: Date | string | null; drawnAt: Date | string | null; keepShown: boolean }, now = Date.now()) {
  if (c.archivedAt) return true;
  const auto = autoArchiveAt(c);
  return auto != null && auto.getTime() <= now;
}

/** "#12" or "#12–#14". */
export const ticketRange = (first: number, last: number) => (first === last ? `#${first}` : `#${first}–#${last}`);

/** A prize as shown anywhere: its words and picture. */
export interface PrizeLabel {
  kind: "CASH" | "ITEM";
  amount: number | null;
  title: string | null;
  titleGu: string | null;
}

/** "₹500" or "₹500 voucher" for cash, the item's name otherwise. */
export function prizeText(p: PrizeLabel, lang: string) {
  const words = lang === "gu" && p.titleGu ? p.titleGu : p.title;
  if (p.kind === "CASH") {
    const money = "₹" + Math.round(p.amount ?? 0).toLocaleString("en-IN");
    return words ? `${money} ${words}` : money;
  }
  return words ?? "";
}

/** Total cash in a prize list (items have no fixed value). */
export const cashTotal = (prizes: { kind: string; amount?: number | null; quantity: number }[]) =>
  prizes.reduce((sum, p) => sum + (p.kind === "CASH" ? (p.amount ?? 0) * p.quantity : 0), 0);

export const winnerCount = (prizes: { quantity: number }[]) => prizes.reduce((n, p) => n + p.quantity, 0);
