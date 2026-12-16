"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, ChevronRight, Info, Lock, MessageCircle, Sparkles, X } from "lucide-react";
import { CONTACT, contactWhatsApp } from "@/lib/contact";
import type { DictKey } from "@/lib/i18n";
import { useI18n } from "../i18n-provider";
import { cx } from "../ui";
import { useAccount } from "./account-context";

export function formatDay(iso: string, lang: string) {
  return new Intl.DateTimeFormat(lang === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

const DISMISS_KEY = "sc_dismissed_notices";

function useDismissed() {
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => {
    try {
      setDismissed(JSON.parse(localStorage.getItem(DISMISS_KEY) || "[]"));
    } catch {
      setDismissed([]);
    }
  }, []);
  const dismiss = (id: string) => {
    const next = [...new Set([...dismissed, id])].slice(-40);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  };
  return { dismissed, dismiss };
}

/** Renewal reminders and announcements, at the top of every owner page. */
export function AccountNotices({ shopName }: { shopName: string }) {
  const account = useAccount();
  const { t, lang } = useI18n();
  const { dismissed, dismiss } = useDismissed();
  if (!account) return null;
  const gu = lang === "gu" ? "font-gu" : "";
  const sub = account.subscription;

  let renewal: { tone: "warn" | "error" | "info"; text: string; key: string } | null = null;
  if (sub.status === "trial" && sub.daysLeft != null && sub.daysLeft <= 7) {
    renewal = {
      tone: sub.daysLeft <= 2 ? "warn" : "info",
      text: sub.daysLeft <= 0 ? t("acct.trialEndsToday") : sub.daysLeft === 1 ? t("acct.trialEndsOne") : t("acct.trialEnds", { n: sub.daysLeft }),
      key: `trial-${sub.endsAt}`,
    };
  } else if (sub.status === "due_soon" && sub.endsAt) {
    renewal = { tone: "info", text: t("acct.dueSoon", { date: formatDay(sub.endsAt, lang) }), key: `due-${sub.endsAt}` };
  } else if (sub.status === "grace" && sub.endsAt && sub.graceEndsAt) {
    renewal = {
      tone: "warn",
      text: t("acct.grace", { date: formatDay(sub.endsAt, lang), grace: formatDay(sub.graceEndsAt, lang) }),
      key: "",
    };
  } else if (sub.status === "overdue" && sub.locked) {
    renewal = { tone: "error", text: t("acct.locked"), key: "" };
  }

  const announcements = account.announcements.filter((a) => !dismissed.includes(`ann-${a.id}`));
  const showRenewal = renewal && (!renewal.key || !dismissed.includes(renewal.key));
  if (!showRenewal && !announcements.length) return null;

  const tones = {
    info: "border-line bg-card",
    warn: "border-[#efdcb8] bg-warn-soft text-[#5c3a0a]",
    error: "border-[#efcfca] bg-decline-soft text-[#7d2418]",
  };

  return (
    <div className="mb-5 flex flex-col gap-2.5">
      {showRenewal && renewal ? (
        <div role="status" className={cx("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border px-4 py-3", tones[renewal.tone])}>
          {renewal.tone === "error" ? (
            <Lock className="size-5 shrink-0" aria-hidden />
          ) : renewal.tone === "warn" ? (
            <AlertTriangle className="size-5 shrink-0" aria-hidden />
          ) : (
            <Sparkles className="size-5 shrink-0 text-accent" aria-hidden />
          )}
          <p className={cx("min-w-0 flex-1 basis-56 text-[15px] leading-snug", gu)}>{renewal.text}</p>
          <a
            href={contactWhatsApp(t("acct.renewMessage", { contact: CONTACT.name, shop: shopName }))}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-approve px-4 text-sm font-medium text-white hover:brightness-95"
          >
            <MessageCircle className="size-4" aria-hidden />
            <span className={gu}>{t("acct.renew")}</span>
          </a>
          {renewal.key ? (
            <button
              type="button"
              onClick={() => dismiss(renewal!.key)}
              aria-label={t("acct.dismiss")}
              className="inline-flex size-9 items-center justify-center rounded-full text-current opacity-60 hover:bg-black/[0.05] hover:opacity-100"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}
      {announcements.map((a) => (
        <div
          key={a.id}
          role="status"
          className={cx("flex items-start gap-3 rounded-2xl border px-4 py-3", a.tone === "warn" ? tones.warn : tones.info)}
        >
          {a.tone === "warn" ? (
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          ) : (
            <Info className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium leading-snug">{a.title}</p>
            {a.body ? <p className="mt-0.5 whitespace-pre-line text-sm opacity-80">{a.body}</p> : null}
          </div>
          <button
            type="button"
            onClick={() => dismiss(`ann-${a.id}`)}
            aria-label={t("acct.dismiss")}
            className="-mr-1 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full opacity-60 hover:bg-black/[0.05] hover:opacity-100"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}

const STEP_LINK: Record<string, string> = {
  logo: "/admin/profile",
  offer: "/admin/offers",
  rewardImages: "/admin/offers",
  standee: "/admin/profile#standee",
  firstStamp: "/admin",
  firstReward: "/admin",
};

/** "Finish setting up" card on the owner's home page, until every step is done. */
export function SetupChecklist() {
  const account = useAccount();
  const { t, lang } = useI18n();
  const { dismissed, dismiss } = useDismissed();
  if (!account || !account.setup.length) return null;
  const steps = account.setup.filter((s) => s.key !== "rewardImages" || account.limits.rewardImages);
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length || dismissed.includes(`setup-${done}`)) return null;
  const gu = lang === "gu" ? "font-gu" : "";
  const pct = Math.round((done / steps.length) * 100);

  return (
    <section aria-labelledby="setup-title" className="mb-6 rounded-[var(--radius-ticket)] border border-line bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="setup-title" className={cx("text-[17px] font-semibold", gu)}>{t("setup.title")}</h2>
          <p className={cx("mt-0.5 text-sm text-stone", gu)}>{t("setup.progress", { done, total: steps.length })}</p>
        </div>
        <button type="button" onClick={() => dismiss(`setup-${done}`)} className={cx("h-9 shrink-0 rounded-full px-3 text-sm text-stone hover:bg-black/[0.04] hover:text-ink", gu)}>
          {t("setup.hide")}
        </button>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("setup.title")}>
        <span className="block h-full rounded-full bg-accent transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-1 sm:grid-cols-2 xl:grid-cols-3">
        {steps.map((s) => (
          <li key={s.key}>
            <Link
              href={STEP_LINK[s.key] ?? "/admin"}
              className={cx("flex min-h-11 items-center gap-3 rounded-xl px-2 text-[15px]", s.done ? "text-stone" : "hover:bg-black/[0.035]")}
            >
              <span
                className={cx(
                  "inline-flex size-6 shrink-0 items-center justify-center rounded-full border",
                  s.done ? "border-approve bg-approve text-white" : "border-line-strong",
                )}
                aria-hidden
              >
                {s.done ? <Check className="size-3.5" /> : null}
              </span>
              <span className={cx("min-w-0 flex-1", s.done && "line-through decoration-1", gu)}>{t(`setup.${s.key}` as DictKey)}</span>
              {s.done ? <span className="sr-only">✓</span> : <ChevronRight className="size-4 text-muted" aria-hidden />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
