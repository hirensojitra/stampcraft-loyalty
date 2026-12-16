"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  ChevronRight,
  Clock,
  Hourglass,
  ListChecks,
  MessageCircle,
  PhoneCall,
  Sparkles,
  TrendingDown,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { formatINR, formatMoney } from "@/lib/billing-shared";
import { cx } from "../ui";
import { PageHeader, Panel, Stat } from "./kit";

interface OverviewData {
  figures: {
    shops: number;
    live: number;
    paying: number;
    trial: number;
    unmanaged: number;
    collectedThisMonth: number;
    paymentsThisMonth: number;
    monthlyRecurring: number;
    renewalsNext7: number;
    overdue: number;
    trialsEnding: number;
    stampsThisWeek: number;
    stampsLastWeek: number;
    waMessages: number;
    waCost: number;
    waPriced: boolean;
    newLeads: number;
    atRisk: number;
  };
  attention: { kind: string; shopId: string | null; title: string; detail: string }[];
  topShops: { id: string; name: string; stamps30d: number; customers: number }[];
}

const KIND: Record<string, { icon: LucideIcon; tone: string; label: string }> = {
  overdue: { icon: AlertTriangle, tone: "bg-decline-soft text-decline", label: "Overdue" },
  grace: { icon: Hourglass, tone: "bg-warn-soft text-[#7a4a0c]", label: "Grace period" },
  trial: { icon: Clock, tone: "bg-[#eef3fb] text-[#29507f]", label: "Trial ending" },
  renewal: { icon: CalendarClock, tone: "bg-warn-soft text-[#7a4a0c]", label: "Renewal" },
  followup: { icon: PhoneCall, tone: "bg-accent/10 text-accent", label: "Follow-up" },
  lead: { icon: Sparkles, tone: "bg-accent/10 text-accent", label: "Lead" },
  quiet: { icon: TrendingDown, tone: "bg-decline-soft text-decline", label: "Quiet shop" },
  setup: { icon: ListChecks, tone: "bg-paper text-stone", label: "Setup" },
  whatsapp: { icon: MessageCircle, tone: "bg-warn-soft text-[#7a4a0c]", label: "WhatsApp limit" },
};

export function Overview() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api<OverviewData>("/api/super/overview").then(setData).catch(() => setFailed(true));
  }, []);

  const f = data?.figures;
  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  })();
  const weekChange = f && f.stampsLastWeek > 0 ? Math.round(((f.stampsThisWeek - f.stampsLastWeek) / f.stampsLastWeek) * 100) : null;

  return (
    <>
      <PageHeader
        title={greeting}
        subtitle={f ? `${f.live} live shop${f.live === 1 ? "" : "s"}, ${f.paying} paying, ${f.trial} on trial.` : failed ? "Could not load the figures." : "Loading…"}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Collected this month" value={f ? formatINR(f.collectedThisMonth) : "–"} hint={f ? `${f.paymentsThisMonth} payment${f.paymentsThisMonth === 1 ? "" : "s"}` : null} href="/super-admin/payments" />
        <Stat label="Monthly recurring" value={f ? formatINR(f.monthlyRecurring) : "–"} hint="From paying shops' plans" />
        <Stat
          label="Overdue"
          value={f?.overdue ?? "–"}
          tone={f && f.overdue > 0 ? "bad" : undefined}
          hint={f ? `${f.renewalsNext7} renewal${f.renewalsNext7 === 1 ? "" : "s"} in 7 days` : null}
          href="/super-admin/shops?status=late"
        />
        <Stat
          label="Trials ending"
          value={f?.trialsEnding ?? "–"}
          tone={f && f.trialsEnding > 0 ? "warn" : undefined}
          hint="In the next 7 days"
          href="/super-admin/shops?status=trial"
        />
        <Stat
          label="Stamps this week"
          value={f ? f.stampsThisWeek.toLocaleString("en-IN") : "–"}
          tone={weekChange != null && weekChange < -20 ? "bad" : undefined}
          hint={weekChange == null ? "Across all shops" : `${weekChange >= 0 ? "+" : ""}${weekChange}% on last week`}
        />
        <Stat
          label="WhatsApp this month"
          value={f ? (f.waPriced ? formatMoney(f.waCost) : f.waMessages.toLocaleString("en-IN")) : "–"}
          hint={f ? (f.waPriced ? `${f.waMessages.toLocaleString("en-IN")} messages` : "messages · set prices in Settings") : null}
          href={f && !f.waPriced ? "/super-admin/settings" : "/super-admin/whatsapp"}
        />
        <Stat label="Shops at risk" value={f?.atRisk ?? "–"} tone={f && f.atRisk > 0 ? "bad" : undefined} hint="Quiet or falling" href="/super-admin/shops?status=risk" />
        <Stat label="New leads" value={f?.newLeads ?? "–"} tone={f && f.newLeads > 0 ? "good" : undefined} hint="Not contacted yet" href="/super-admin/leads" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="Needs attention" action={data ? <span className="num text-sm text-stone">{data.attention.length}</span> : null}>
          {!data ? (
            <p className="px-5 py-8 text-center text-stone">{failed ? "Could not load." : "Loading…"}</p>
          ) : data.attention.length === 0 ? (
            <p className="px-5 py-10 text-center text-stone">Nothing needs you right now.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.attention.map((a, i) => {
                const k = KIND[a.kind] ?? KIND.setup!;
                const Icon = k.icon;
                const href = a.shopId ? `/super-admin/shops/${a.shopId}` : "/super-admin/leads";
                return (
                  <li key={i}>
                    <Link href={href} className="flex items-center gap-3 px-5 py-3.5 hover:bg-black/[0.02]">
                      <span className={cx("inline-flex size-9 shrink-0 items-center justify-center rounded-xl", k.tone)}>
                        <Icon className="size-[18px]" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{a.title}</span>
                        <span className="block text-sm text-stone">{a.detail}</span>
                      </span>
                      <span className="hidden text-xs text-muted sm:block">{k.label}</span>
                      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Busiest shops, 30 days">
          {data && data.topShops.length ? (
            <ol className="divide-y divide-line">
              {data.topShops.map((s, i) => {
                const max = Math.max(1, data.topShops[0]!.stamps30d);
                return (
                  <li key={s.id}>
                    <Link href={`/super-admin/shops/${s.id}`} className="block px-5 py-3 hover:bg-black/[0.02]">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-[15px] font-medium">
                          <span className="num mr-2 text-muted">{i + 1}</span>
                          {s.name}
                        </span>
                        <span className="num text-sm text-stone">{s.stamps30d.toLocaleString("en-IN")}</span>
                      </span>
                      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-paper">
                        <span className="block h-full rounded-full bg-accent" style={{ width: `${(s.stamps30d / max) * 100}%` }} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="px-5 py-8 text-center text-stone">{data ? "No shops yet." : "Loading…"}</p>
          )}
        </Panel>
      </div>
    </>
  );
}
