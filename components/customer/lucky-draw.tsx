"use client";

import { ChevronRight, Tickets, Trophy } from "lucide-react";
import { formatINR } from "@/lib/billing-shared";
import type { PublicLuckyDraw } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Notice, cx } from "../ui";

/** Ticket numbers shown before "+N more". */
const SHOW_TICKETS = 40;

const showDay = (d: string, lang: string) =>
  new Intl.DateTimeFormat(lang === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

function useDrawText() {
  const { t, lang } = useI18n();
  return {
    title: (d: PublicLuckyDraw) => (lang === "gu" && d.titleGu ? d.titleGu : d.title),
    prize: (d: PublicLuckyDraw) => (lang === "gu" && d.prizeGu ? d.prizeGu : d.prize),
    rule: (d: PublicLuckyDraw) =>
      d.perAmount
        ? t("draw.rulePer", { min: formatINR(d.minBill), per: formatINR(d.perAmount), max: d.maxTicketsPerBill })
        : t("draw.ruleOne", { min: formatINR(d.minBill) }),
  };
}

/** The lucky-draw tab: each draw's prize, dates, how to get tickets, this customer's ticket numbers and the winner. */
export function LuckyDrawTab({ draws }: { draws: PublicLuckyDraw[] }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const text = useDrawText();
  if (!draws.length) return <Notice className={gu}>{t("draw.c.none")}</Notice>;
  return (
    <div className="flex flex-col gap-4">
      {draws.map((d) => {
        const prize = text.prize(d);
        const extra = d.myTickets.length - SHOW_TICKETS;
        return (
          <section key={d.id} className="ticket overflow-hidden px-5 py-5" aria-label={text.title(d)}>
            <div className="flex items-start gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-ink">
                <Trophy className="size-6" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cx("text-xs font-semibold uppercase tracking-wide text-accent", gu)}>{text.title(d)}</p>
                <p className={cx("text-[19px] font-semibold leading-snug", gu)}>{t("draw.c.heading", { prize })}</p>
                <p className={cx("mt-0.5 text-sm text-stone", gu)}>
                  {d.status === "upcoming"
                    ? t("draw.c.starts", { date: showDay(d.startDate, lang) })
                    : d.status === "running"
                      ? t("draw.c.ends", { date: showDay(d.endDate, lang) })
                      : t("draw.c.endedOn", { date: showDay(d.endDate, lang) })}
                </p>
              </div>
            </div>

            {d.status === "running" || d.status === "upcoming" ? (
              <p className={cx("mt-4 rounded-xl bg-paper px-3 py-2.5 text-sm", gu)}>
                <span className="font-semibold">{t("draw.c.howTo")} </span>
                {text.rule(d)}
              </p>
            ) : null}

            {d.winner ? (
              <p className={cx("mt-4 rounded-xl bg-accent/[0.1] px-3 py-2.5 text-[15px] font-semibold", gu)}>
                {d.winner.mine ? t("draw.c.youWon", { prize }) : t("draw.c.winner", { name: d.winner.firstName, n: d.winner.ticketNo })}
              </p>
            ) : d.status === "ended" ? (
              <p className={cx("mt-4 text-sm font-medium", gu)}>{t("draw.c.ended")}</p>
            ) : null}

            {d.status !== "upcoming" ? (
              <div className="mt-4">
                <p className={cx("flex items-center gap-1.5 text-sm font-semibold", gu)}>
                  <Tickets className="size-4 text-accent" aria-hidden />
                  {t("draw.c.myTickets", { n: d.myTickets.length })}
                </p>
                {d.myTickets.length ? (
                  <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t("draw.c.myTickets", { n: d.myTickets.length })}>
                    {d.myTickets.slice(0, SHOW_TICKETS).map((n) => (
                      <li
                        key={n}
                        className={cx(
                          "num rounded-lg border px-2.5 py-1 text-sm font-semibold",
                          d.winner?.mine && d.winner.ticketNo === n ? "border-accent bg-accent text-accent-ink" : "border-dashed border-accent/50 bg-card",
                        )}
                      >
                        #{n}
                      </li>
                    ))}
                    {extra > 0 ? <li className={cx("px-1 py-1 text-sm text-stone", gu)}>{t("draw.c.more", { n: extra })}</li> : null}
                  </ul>
                ) : d.status === "running" ? (
                  <p className={cx("mt-1 text-sm text-stone", gu)}>{t("draw.c.noTickets")}</p>
                ) : null}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

/** A small line on the stamp card tab, so customers notice a running draw. */
export function LuckyDrawTeaser({ draws, onOpen }: { draws: PublicLuckyDraw[]; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const text = useDrawText();
  const d = draws.find((x) => x.status === "running") ?? draws.find((x) => x.winner?.mine);
  if (!d) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-accent/40 bg-accent/[0.06] px-4 py-3 text-left hover:bg-accent/[0.1]"
    >
      <Tickets className="size-5 shrink-0 text-accent" aria-hidden />
      <span className={cx("min-w-0 flex-1 text-sm", gu)}>
        <span className="block font-semibold">{t("draw.c.heading", { prize: text.prize(d) })}</span>
        <span className="text-stone">{d.myTickets.length ? t("draw.c.myTickets", { n: d.myTickets.length }) : text.rule(d)}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-stone" aria-hidden />
    </button>
  );
}
