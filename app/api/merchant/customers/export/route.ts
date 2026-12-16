import { prisma } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { customerWhere, parseFilter } from "@/lib/customers";
import { APP_TIMEZONE } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const fmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export async function GET(req: Request) {
  try {
    const user = await requireOwner();
    const url = new URL(req.url);
    const where = customerWhere(user.shopId, url.searchParams.get("q") ?? "", parseFilter(url.searchParams.get("filter")));

    const [offers, customers] = await Promise.all([
      prisma.offer.findMany({ where: { shopId: user.shopId }, orderBy: { sortOrder: "asc" } }),
      prisma.customer.findMany({ where, orderBy: { createdAt: "asc" }, include: { cards: true } }),
    ]);

    const header = [
      "Name",
      "WhatsApp (+91)",
      "Verified",
      "Total visits",
      "Last visit",
      "Joined",
      ...offers.map((o) => `${o.title} (stamps)`),
    ];
    const rows = customers.map((c) => [
      c.name,
      c.phone,
      c.waVerifiedAt ? "Yes" : "No",
      c.totalVisits,
      c.lastVisitAt ? fmt.format(c.lastVisitAt) : "",
      fmt.format(c.createdAt),
      ...offers.map((o) => c.cards.find((card) => card.offerId === o.id)?.currentStamps ?? 0),
    ]);

    // BOM so Excel opens Gujarati names correctly.
    const csv = "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    // File name dated by the India calendar, not UTC.
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE }).format(new Date());
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="customers-${date}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
