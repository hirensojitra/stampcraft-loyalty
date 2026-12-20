"use client";

import { useEffect, useState } from "react";
import { Check, FileText, X } from "lucide-react";
import { api } from "@/lib/api-client";
import { formatINR, type SubscriptionState } from "@/lib/billing-shared";
import type { DictKey } from "@/lib/i18n";
import { useI18n } from "../i18n-provider";
import { cx } from "../ui";
import { useAccount } from "./account-context";
import { formatDay } from "./account-notices";

interface PaymentRow {
  id: string;
  receiptNo: number;
  amount: number;
  method: string;
  paidAt: string;
  periodStart: string;
  periodEnd: string;
  planName: string | null;
}

/** The owner's plan, what it includes and their receipts. */
export function BillingSection() {
  const { t, lang } = useI18n();
  const account = useAccount();
  const [data, setData] = useState<{ subscription: SubscriptionState & { planName: string | null }; payments: PaymentRow[] } | null>(null);
  useEffect(() => {
    api<typeof data>("/api/merchant/billing").then(setData).catch(() => undefined);
  }, []);
  const gu = lang === "gu" ? "font-gu" : "";
  const sub = data?.subscription ?? account?.subscription;
  if (!sub) return null;
  const limits = account?.limits;

  const tone =
    sub.status === "overdue" || sub.status === "grace"
      ? "bg-decline-soft text-decline"
      : sub.status === "due_soon" || sub.status === "trial"
        ? "bg-warn-soft text-[#7a4a0c]"
        : "bg-approve-soft text-approve";
  const dateLine = !sub.endsAt
    ? null
    : sub.status === "trial"
      ? t("billing.trialUntil", { date: formatDay(sub.endsAt, lang) })
      : sub.status === "grace" || sub.status === "overdue"
        ? t("billing.endedOn", { date: formatDay(sub.endsAt, lang) })
        : t("billing.paidUntil", { date: formatDay(sub.endsAt, lang) });

  const features: [string, boolean][] = limits
    ? [
        [limits.maxOffers == null ? t("billing.offersAny") : t("billing.offers", { n: limits.maxOffers }), true],
        [limits.maxStaff == null ? t("billing.staffAny") : t("billing.staff", { n: limits.maxStaff }), true],
        [t("billing.photos"), limits.rewardImages],
        [t("billing.welcome"), limits.welcomeStamps],
        [t("billing.standeePro"), limits.standeePro],
      ]
    : [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-4">
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-semibold">{sub.planName ?? <span className={gu}>{t("billing.noPlan")}</span>}</p>
          {dateLine ? <p className={cx("mt-0.5 text-sm text-stone", gu)}>{dateLine}</p> : null}
        </div>
        <span className={cx("rounded-full px-3 py-1 text-sm font-medium", tone, gu)}>{t(`billing.status.${sub.status}` as DictKey)}</span>
      </div>

      {features.length ? (
        <div>
          <p className={cx("text-sm font-medium text-stone", gu)}>{t("billing.includes")}</p>
          <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {features.map(([label, on]) => (
              <li key={label} className={cx("flex items-center gap-2 text-[15px]", !on && "text-muted line-through decoration-1", gu)}>
                {on ? <Check className="size-4 text-approve" aria-hidden /> : <X className="size-4" aria-hidden />}
                {label}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <p className={cx("text-sm font-medium text-stone", gu)}>{t("billing.history")}</p>
        {data && data.payments.length === 0 ? (
          <p className={cx("mt-2 text-[15px] text-stone", gu)}>{t("billing.empty")}</p>
        ) : (
          <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-card">
            {(data?.payments ?? []).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="num text-[15px] font-medium">{formatINR(p.amount)}</p>
                  <p className="num text-sm text-stone">
                    {formatDay(p.periodStart, lang)} – {formatDay(p.periodEnd, lang)}
                  </p>
                </div>
                <a
                  href={`/receipt/${p.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-3.5 text-sm font-medium hover:border-line-strong"
                >
                  <FileText className="size-4" aria-hidden />
                  <span className={gu}>{t("billing.receiptNo", { n: p.receiptNo })}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
