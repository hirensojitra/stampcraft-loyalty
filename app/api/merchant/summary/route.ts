import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { APP_TIMEZONE, startOfTodayInTz } from "@/lib/time";
import type { CounterSummary } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY_MS = 24 * 3600 * 1000;

/** Today's numbers for the counter dashboard, plus stamps per day for the last week. */
export const GET = handle(async () => {
  const user = await requireShopUser();
  const shopId = user.shopId;
  const today = startOfTodayInTz();
  const yesterday = new Date(today.getTime() - DAY_MS);
  const weekStart = new Date(today.getTime() - 6 * DAY_MS);
  const now = new Date();

  const approvedSince = (type: "STAMP" | "REDEEM", from: Date, to?: Date) =>
    prisma.stampRequest.count({
      where: { shopId, type, status: "APPROVED", handledAt: { gte: from, ...(to ? { lt: to } : {}) } },
    });

  const [waiting, stampsToday, stampsYesterday, rewardsToday, newCustomersToday, customersTotal, perDay] = await Promise.all([
    prisma.stampRequest.count({ where: { shopId, status: "PENDING", expiresAt: { gt: now } } }),
    approvedSince("STAMP", today),
    approvedSince("STAMP", yesterday, today),
    prisma.win.count({ where: { shopId, status: "REDEEMED", redeemedAt: { gte: today } } }),
    prisma.customer.count({ where: { shopId, createdAt: { gte: today } } }),
    prisma.customer.count({ where: { shopId } }),
    prisma.$queryRaw<{ day: string; n: bigint }[]>`
      SELECT to_char(("handledAt" AT TIME ZONE 'UTC') AT TIME ZONE ${APP_TIMEZONE}, 'YYYY-MM-DD') AS day, count(*) AS n
      FROM "StampRequest"
      WHERE "shopId" = ${shopId} AND type = 'STAMP' AND status = 'APPROVED' AND "handledAt" >= ${weekStart}
      GROUP BY 1`,
  ]);

  const counts = new Map(perDay.map((r) => [r.day, Number(r.n)]));
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });
  const week = Array.from({ length: 7 }, (_, i) => {
    // Noon of each local day, so the key never slips across midnight.
    const key = dayKey.format(new Date(weekStart.getTime() + i * DAY_MS + 12 * 3600 * 1000));
    return { date: key, stamps: counts.get(key) ?? 0 };
  });

  const summary: CounterSummary = {
    waiting,
    stampsToday,
    stampsYesterday,
    rewardsToday,
    newCustomersToday,
    customersTotal,
    week,
  };
  return json(summary);
});
