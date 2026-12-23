import { z } from "zod";

/** Longest a lucky draw can run. */
export const MAX_DRAW_DAYS = 90;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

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
    prize: z.string().trim().min(2, "Write the prize").max(80),
    prizeGu: z.string().trim().max(80).nullable().optional(),
    drawNeedsTarget: z.boolean().default(false),
  })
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

/** "#12" or "#12–#14". */
export const ticketRange = (first: number, last: number) => (first === last ? `#${first}` : `#${first}–#${last}`);
