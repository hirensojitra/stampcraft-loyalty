"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Gift, Stamp, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/api-client";
import type { CounterSummary } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { cx } from "../ui";

/** Fired by the live queue whenever something arrives or is handled. */
export const COUNTER_CHANGED = "sc:counter-changed";
export const announceCounterChange = () => window.dispatchEvent(new Event(COUNTER_CHANGED));

function greetingKey(hour: number) {
  if (hour < 12) return "home.morning" as const;
  if (hour < 17) return "home.afternoon" as const;
  return "home.evening" as const;
}

/** Seven small bars, today in the accent colour. */
function WeekBars({ week, label }: { week: CounterSummary["week"]; label: string }) {
  const max = Math.max(1, ...week.map((d) => d.stamps));
  return (
    <div className="flex h-10 items-end gap-1" role="img" aria-label={label}>
      {week.map((d, i) => (
        <span
          key={d.date}
          className={cx("w-full rounded-[3px] transition-[height]", i === week.length - 1 ? "bg-accent" : "bg-ink/12")}
          style={{ height: `${Math.max(8, (d.stamps / max) * 100)}%` }}
          title={`${d.date}: ${d.stamps}`}
        />
      ))}
    </div>
  );
}

export function CounterOverview({ userName }: { userName: string }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const [data, setData] = useState<CounterSummary | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<CounterSummary>("/api/merchant/summary"));
    } catch {
      /* keep the last numbers */
    }
  }, []);

  useEffect(() => {
    setHour(new Date().getHours());
    void load();
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void load(), 500);
    };
    window.addEventListener(COUNTER_CHANGED, refresh);
    const id = setInterval(() => void load(), 60_000);
    return () => {
      window.removeEventListener(COUNTER_CHANGED, refresh);
      clearInterval(id);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);

  const first = userName.split(" ")[0] ?? userName;
  const delta = data ? data.stampsToday - data.stampsYesterday : 0;
  const dateLabel = new Intl.DateTimeFormat(lang === "gu" ? "gu-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(),
  );
  const n = (v: number | undefined) => (v == null ? "–" : v.toLocaleString("en-IN"));

  return (
    <section aria-label={t("home.today")} className="mb-8">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <p className={cx("text-sm text-stone", gu)} suppressHydrationWarning>
            {dateLabel}
          </p>
          <h1 className={cx("mt-1 text-[26px] font-semibold leading-tight tracking-tight sm:text-3xl", gu)}>
            {hour == null ? t("home.hello", { name: first }) : t(greetingKey(hour), { name: first })}
          </h1>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {/* Waiting now: the one number that needs action. */}
        <div
          className={cx(
            "relative col-span-2 overflow-hidden rounded-[20px] p-4 sm:p-5 lg:col-span-1",
            data && data.waiting > 0
              ? "bg-accent text-accent-ink shadow-[0_18px_40px_-22px_var(--accent)]"
              : "border border-line bg-card",
          )}
        >
          <div
            className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-white/15 blur-[2px]"
            aria-hidden
          />
          <div className="flex items-center justify-between gap-3">
            <p className={cx("text-sm font-medium", data && data.waiting > 0 ? "opacity-90" : "text-stone", gu)}>{t("home.waiting")}</p>
            {data && data.waiting > 0 ? (
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />
                <span className="relative inline-flex size-2.5 rounded-full bg-current" />
              </span>
            ) : null}
          </div>
          <p className="num mt-2 text-[40px] font-semibold leading-none tracking-tight">{n(data?.waiting)}</p>
          <p className={cx("mt-2 text-sm", data && data.waiting > 0 ? "opacity-90" : "text-stone", gu)}>
            {data && data.waiting > 0 ? t("home.waitingHint") : t("home.allClear")}
          </p>
        </div>

        <div className="rounded-[20px] border border-line bg-card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-8 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <Stamp className="size-4" aria-hidden />
            </span>
            <p className={cx("text-sm font-medium text-stone", gu)}>{t("home.stamps")}</p>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3">
            <p className="num text-[32px] font-semibold leading-none tracking-tight">{n(data?.stampsToday)}</p>
            {data ? (
              <span
                className={cx(
                  "num inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold",
                  delta >= 0 ? "bg-approve-soft text-approve" : "bg-decline-soft text-decline",
                )}
                title={t("home.vsYesterday", { n: data.stampsYesterday })}
              >
                {delta >= 0 ? <ArrowUpRight className="size-3.5" aria-hidden /> : <ArrowDownRight className="size-3.5" aria-hidden />}
                {Math.abs(delta)}
              </span>
            ) : null}
          </div>
          <div className="mt-3">
            {data ? <WeekBars week={data.week} label={t("home.week")} /> : <div className="h-10" />}
          </div>
        </div>

        <div className="rounded-[20px] border border-line bg-card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-8 items-center justify-center rounded-xl bg-approve-soft text-approve">
              <Gift className="size-4" aria-hidden />
            </span>
            <p className={cx("text-sm font-medium text-stone", gu)}>{t("home.rewards")}</p>
          </div>
          <p className="num mt-3 text-[32px] font-semibold leading-none tracking-tight">{n(data?.rewardsToday)}</p>
          <p className={cx("mt-3 text-sm text-stone", gu)}>{t("home.rewardsHint")}</p>
        </div>

        <div className="col-span-2 rounded-[20px] border border-line bg-card p-4 sm:p-5 lg:col-span-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-8 items-center justify-center rounded-xl bg-[#e8eefb] text-[#2f55b7]">
              <Users className="size-4" aria-hidden />
            </span>
            <p className={cx("text-sm font-medium text-stone", gu)}>{t("home.customers")}</p>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3 lg:block">
            <p className="num text-[32px] font-semibold leading-none tracking-tight">{n(data?.customersTotal)}</p>
            <p className={cx("inline-flex items-center gap-1.5 text-sm text-stone lg:mt-3", gu)}>
              <UserPlus className="size-4 text-approve" aria-hidden />
              {t("home.newToday", { n: data?.newCustomersToday ?? 0 })}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
