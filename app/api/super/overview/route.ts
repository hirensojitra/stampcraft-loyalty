import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { platformSettings } from "@/lib/billing";
import { endOfIndiaDay } from "@/lib/billing-shared";
import { superShopRows } from "@/lib/super-data";
import { startOfMonthInTz } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 24 * 3600 * 1000;

interface AttentionItem {
  kind: "overdue" | "grace" | "trial" | "renewal" | "quiet" | "setup" | "whatsapp" | "followup" | "lead";
  shopId: string | null;
  title: string;
  detail: string;
  /** Lower comes first. */
  rank: number;
}

export const GET = handle(async () => {
  await requireSuperAdmin();
  const now = new Date();
  const monthStart = startOfMonthInTz();
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const [shops, settings, collected, stampsWeek, stampsPrevWeek, followUps, leadsDue, newLeads] = await Promise.all([
    superShopRows(),
    platformSettings(),
    prisma.payment.aggregate({ where: { voidedAt: null, paidAt: { gte: monthStart } }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.stampRequest.count({ where: { type: "STAMP", status: "APPROVED", handledAt: { gte: weekAgo } } }),
    prisma.stampRequest.count({ where: { type: "STAMP", status: "APPROVED", handledAt: { gte: new Date(now.getTime() - 14 * DAY), lt: weekAgo } } }),
    prisma.shopNote.findMany({
      where: { doneAt: null, followUpAt: { lte: endOfIndiaDay(0) } },
      include: { shop: { select: { name: true } } },
      orderBy: { followUpAt: "asc" },
      take: 20,
    }),
    prisma.lead.findMany({
      where: { status: { in: ["NEW", "CONTACTED", "DEMO"] }, followUpAt: { lte: endOfIndiaDay(0) } },
      orderBy: { followUpAt: "asc" },
      take: 20,
    }),
    prisma.lead.count({ where: { status: "NEW" } }),
  ]);

  const live = shops.filter((s) => s.isActive);
  const paying = live.filter((s) => s.subscription.status === "active" || s.subscription.status === "due_soon");
  // What the paying shops bring in each month, from their plan's monthly price.
  const monthlyRecurring = paying.reduce((n, s) => n + (s.plan?.priceMonthly ?? 0), 0);
  const waCost = shops.reduce((n, s) => n + s.whatsapp.costThisMonth, 0);
  const waMessages = shops.reduce((n, s) => n + s.whatsapp.otpThisMonth + s.whatsapp.rewardThisMonth, 0);

  const items: AttentionItem[] = [];
  for (const s of live) {
    const sub = s.subscription;
    if (sub.status === "overdue") {
      items.push({ kind: "overdue", shopId: s.id, title: s.name, detail: `Payment overdue since ${day(sub.endsAt)}${sub.locked ? ", settings locked" : ""}`, rank: 0 });
    } else if (sub.status === "grace") {
      items.push({ kind: "grace", shopId: s.id, title: s.name, detail: `Ended ${day(sub.endsAt)}, grace period until ${day(sub.graceEndsAt)}`, rank: 1 });
    } else if (sub.status === "trial" && (sub.daysLeft ?? 99) <= 3) {
      items.push({ kind: "trial", shopId: s.id, title: s.name, detail: sub.daysLeft! <= 0 ? "Trial ends today" : `Trial ends in ${sub.daysLeft} day${sub.daysLeft === 1 ? "" : "s"}`, rank: 2 });
    } else if (sub.status === "due_soon") {
      items.push({ kind: "renewal", shopId: s.id, title: s.name, detail: `Renewal due ${day(sub.endsAt)}`, rank: 3 });
    }
    if (s.health.atRisk) items.push({ kind: "quiet", shopId: s.id, title: s.name, detail: s.health.reason ?? "Quiet", rank: 4 });
    const done = s.setup.filter((x) => x.done).length;
    if (done < s.setup.length && now.getTime() - new Date(s.createdAt).getTime() > 3 * DAY && !s.health.atRisk) {
      const missing = s.setup.filter((x) => !x.done).length;
      items.push({ kind: "setup", shopId: s.id, title: s.name, detail: `Setup not finished: ${missing} step${missing === 1 ? "" : "s"} left`, rank: 5 });
    }
    const limit = s.whatsapp.monthlyLimit;
    if (limit && s.whatsapp.rewardAlertsAllowed && s.whatsapp.rewardThisMonth >= limit * 0.8) {
      items.push({ kind: "whatsapp", shopId: s.id, title: s.name, detail: `${s.whatsapp.rewardThisMonth} of ${limit} WhatsApp reward alerts used`, rank: 6 });
    }
  }
  for (const n of followUps) {
    const when = n.followUpAt && day(n.followUpAt.toISOString()) !== day(now.toISOString()) && n.followUpAt < now ? `since ${day(n.followUpAt.toISOString())}` : "today";
    items.push({ kind: "followup", shopId: n.shopId, title: n.shop.name, detail: `Follow up ${when}: ${n.body.slice(0, 90)}`, rank: 2.5 });
  }
  for (const l of leadsDue) {
    items.push({ kind: "lead", shopId: null, title: `Lead: ${l.shopName}`, detail: `Follow up with ${l.name}${l.city ? `, ${l.city}` : ""}`, rank: 2.6 });
  }
  items.sort((a, b) => a.rank - b.rank);

  const inDays = (iso: string | null, days: number) => !!iso && new Date(iso).getTime() - now.getTime() <= days * DAY;
  return json({
    figures: {
      shops: shops.length,
      live: live.length,
      paying: paying.length,
      trial: live.filter((s) => s.subscription.status === "trial").length,
      unmanaged: live.filter((s) => s.subscription.status === "unmanaged").length,
      collectedThisMonth: collected._sum.amount ?? 0,
      paymentsThisMonth: collected._count._all,
      monthlyRecurring,
      renewalsNext7: live.filter((s) => (s.subscription.status === "active" || s.subscription.status === "due_soon") && inDays(s.subscription.endsAt, 7)).length,
      overdue: live.filter((s) => s.subscription.status === "overdue" || s.subscription.status === "grace").length,
      trialsEnding: live.filter((s) => s.subscription.status === "trial" && inDays(s.subscription.endsAt, 7)).length,
      stampsThisWeek: stampsWeek,
      stampsLastWeek: stampsPrevWeek,
      waMessages,
      waCost: Math.round(waCost * 100) / 100,
      waPriced: settings.waCostOtp > 0 || settings.waCostReward > 0,
      newLeads,
      atRisk: live.filter((s) => s.health.atRisk).length,
    },
    attention: items.slice(0, 40),
    topShops: [...live].sort((a, b) => b.stamps30d - a.stamps30d).slice(0, 5).map((s) => ({ id: s.id, name: s.name, stamps30d: s.stamps30d, customers: s.customers })),
  });
});

function day(iso: string | null) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}
