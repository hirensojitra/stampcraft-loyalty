"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Delete, Gift, Hourglass, KeyRound, Sparkles, Stamp } from "lucide-react";
import { ApiError, api, formatDuration } from "@/lib/api-client";
import { formatRupees } from "@/lib/stamp-rules";
import type { CardState, RealtimeEvent, WinItem } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Notice, cx, useToast } from "../ui";
import { RecentActivity } from "./recent-activity";
import { announceCounterChange } from "./counter-overview";

interface PinOffer {
  id: string;
  title: string;
  titleGu: string | null;
  totalStamps: number;
  stamps: number;
  status: "ready" | "wait" | "full";
  waitSeconds: number;
  instantAmount: number | null;
}

interface Lookup {
  customer: { name: string; phoneLast4: string; totalVisits: number };
  offers: PinOffer[];
  billRequired: boolean;
}

interface Done {
  requestId: string;
  customerName: string;
  offerTitle: string;
  totalStamps: number;
  card: CardState;
  wins: WinItem[];
  scratchCards: number;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"] as const;

/** The counter: type the customer's PIN, check who it is, add the bill and give the stamp. */
export function PinCounter({ showPhoneHint }: { showPhoneHint: boolean }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const toast = useToast();
  const [undoing, setUndoing] = useState(false);
  const [digits, setDigits] = useState("");
  const [finding, setFinding] = useState(false);
  const [found, setFound] = useState<Lookup | null>(null);
  const [offerId, setOfferId] = useState<string | null>(null);
  const [bill, setBill] = useState("");
  const [giving, setGiving] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [activityVersion, setActivityVersion] = useState(0);
  const billRef = useRef<HTMLInputElement>(null);

  const describe = useCallback((err: unknown) => (err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic")), [t]);

  const reset = useCallback(() => {
    setDigits("");
    setFound(null);
    setOfferId(null);
    setBill("");
    setDone(null);
    setError(null);
  }, []);

  const lookup = useCallback(
    async (pin: string) => {
      setFinding(true);
      setError(null);
      try {
        const res = await api<Lookup>("/api/merchant/pin", { body: { pin } });
        setFound(res);
        setOfferId(res.offers.find((o) => o.status === "ready")?.id ?? null);
        setTimeout(() => billRef.current?.focus(), 50);
      } catch (err) {
        setError(describe(err));
        setShake((n) => n + 1);
        setTimeout(() => setDigits(""), 450);
      } finally {
        setFinding(false);
      }
    },
    [describe],
  );

  const press = useCallback(
    (key: (typeof KEYS)[number]) => {
      if (finding || found || done) return;
      if (key === "clear") return setDigits("");
      if (key === "back") return setDigits((d) => d.slice(0, -1));
      if (digits.length >= 4) return;
      setError(null);
      const next = digits + key;
      setDigits(next);
      if (next.length === 4) void lookup(next);
    },
    [digits, finding, found, done, lookup],
  );

  // Typing on a keyboard works too, unless the cursor is in another box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key as (typeof KEYS)[number]);
      else if (e.key === "Backspace") press("back");
      else if (e.key === "Escape") reset();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, reset]);

  // Stamps and corrections from other screens of this shop refresh the list.
  useEffect(() => {
    const es = new EventSource("/api/merchant/stream");
    es.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data) as RealtimeEvent;
        if (event.type === "request.updated" || event.type === "request.created") {
          setActivityVersion((v) => v + 1);
          announceCounterChange();
        }
      } catch {
        /* ignore malformed frames */
      }
    };
    return () => es.close();
  }, []);

  // Back to the keypad a while after a stamp.
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(reset, 8000);
    return () => clearTimeout(timer);
  }, [done, reset]);

  const offer = found?.offers.find((o) => o.id === offerId) ?? null;
  const billNumber = bill ? Number(bill) : null;
  const canGive = Boolean(offer && offer.status === "ready" && (!found?.billRequired || (billNumber ?? 0) > 0));

  async function give() {
    if (!offer || !canGive) return;
    setGiving(true);
    setError(null);
    try {
      const res = await api<Done>("/api/merchant/pin/stamp", { body: { pin: digits, offerId: offer.id, billAmount: billNumber || null } });
      setDone(res);
      setActivityVersion((v) => v + 1);
      announceCounterChange();
      if ("vibrate" in navigator) navigator.vibrate?.(30);
    } catch (err) {
      setError(describe(err));
      if (err instanceof ApiError && (err.code === "PIN_UNKNOWN" || err.code === "PIN_TOO_MANY")) {
        setFound(null);
        setDigits("");
      }
    } finally {
      setGiving(false);
    }
  }

  /** Takes back the stamp just given (a wrong card, a wrong customer). */
  async function undo() {
    if (!done) return;
    setUndoing(true);
    try {
      await api(`/api/merchant/requests/${done.requestId}/undo`, { body: {} });
      toast(t("queue.undoneReversed"), "success");
      reset();
      setActivityVersion((v) => v + 1);
      announceCounterChange();
    } catch (err) {
      setError(describe(err));
    } finally {
      setUndoing(false);
    }
  }

  const offerTitle = (o: { title: string; titleGu: string | null }) => (lang === "gu" && o.titleGu ? o.titleGu : o.title);

  return (
    <div className="flex flex-col gap-8">
      <section className="ticket overflow-hidden" aria-labelledby="counter-title">
        <div className="pin-card relative overflow-hidden px-6 pb-6 pt-5 text-accent-ink">
          <span aria-hidden className="pin-blob pin-blob-a" />
          <h2 id="counter-title" className={cx("relative flex items-center gap-2 text-xl font-semibold tracking-tight", gu)}>
            <KeyRound className="size-5" aria-hidden />
            {t("counter.title")}
          </h2>
          <p className={cx("relative mt-1 text-[15px] opacity-90", gu)}>{t("counter.hint")}</p>

          <PinBoxes digits={digits} shake={shake} active={!found && !done} label={t("counter.pinLabel")} />
        </div>

        <div className="px-5 py-5 sm:px-6">
          {error ? (
            <Notice tone="error" className={cx("mb-4", gu)}>
              {error}
            </Notice>
          ) : null}

          {done ? (
            <div className="flex flex-col items-center py-2 text-center" role="status">
              <span className="pin-pop flex size-16 items-center justify-center rounded-full bg-approve text-white shadow-lg">
                <Check className="size-9" strokeWidth={3} aria-hidden />
              </span>
              <p className={cx("mt-4 text-xl font-semibold", gu)}>{t("counter.done", { name: done.customerName })}</p>
              <p className={cx("num mt-1 text-[15px] text-stone", gu)}>
                {t("counter.doneCard", { n: done.card.currentStamps, total: done.totalStamps, card: done.offerTitle })}
              </p>
              {done.wins.map((w) => (
                <p key={w.id} className={cx("mt-3 flex items-center gap-2 rounded-full bg-accent/10 px-4 py-2 text-sm font-semibold text-accent", gu)}>
                  <Gift className="size-4" aria-hidden />
                  {t("counter.doneWin", { reward: w.rewardTitle })}
                </p>
              ))}
              {done.scratchCards > 0 ? (
                <p className={cx("mt-2 flex items-center gap-2 text-sm font-medium text-stone", gu)}>
                  <Sparkles className="size-4" aria-hidden />
                  {t("counter.doneScratch")}
                </p>
              ) : null}
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button size="lg" className="min-w-56" onClick={reset} autoFocus>
                  <span className={gu}>{t("counter.next")}</span>
                </Button>
                <Button size="lg" variant="secondary" loading={undoing} onClick={() => void undo()}>
                  <span className={gu}>{t("queue.undo")}</span>
                </Button>
              </div>
            </div>
          ) : found ? (
            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                void give();
              }}
            >
              <div className="flex items-center gap-3.5">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-accent-ink">
                  {found.customer.name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold">{found.customer.name}</p>
                  <p className={cx("num text-sm text-stone", gu)}>
                    •••• {found.customer.phoneLast4} · {t("counter.visits", { n: found.customer.totalVisits })}
                  </p>
                </div>
              </div>

              <fieldset>
                {found.offers.length > 1 ? <legend className={cx("mb-2 text-sm font-medium", gu)}>{t("counter.chooseCard")}</legend> : null}
                <div role="radiogroup" className="flex flex-col gap-2">
                  {found.offers.map((o) => {
                    const selected = o.id === offerId;
                    const ready = o.status === "ready";
                    return (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={!ready}
                        onClick={() => setOfferId(o.id)}
                        className={cx(
                          "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                          selected ? "border-accent bg-accent/[0.08] ring-1 ring-accent" : "border-line bg-card",
                          !ready && "opacity-60",
                        )}
                      >
                        <Stamp className={cx("size-5 shrink-0", selected ? "text-accent" : "text-stone")} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className={cx("block truncate text-[15px] font-medium", gu)}>{offerTitle(o)}</span>
                          <span className="mt-1.5 flex items-center gap-2">
                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07]">
                              <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (o.stamps / o.totalStamps) * 100)}%` }} />
                            </span>
                            <span className={cx("num shrink-0 text-xs text-stone", gu)}>{t("counter.stamps", { n: o.stamps, total: o.totalStamps })}</span>
                          </span>
                        </span>
                        {o.status === "wait" ? (
                          <span className={cx("num flex shrink-0 items-center gap-1 text-xs font-medium text-stone", gu)}>
                            <Hourglass className="size-3.5" aria-hidden />
                            {t("counter.statusWait", { time: formatDuration(o.waitSeconds) })}
                          </span>
                        ) : o.status === "full" ? (
                          <span className={cx("shrink-0 text-xs font-medium text-stone", gu)}>{t("counter.statusFull")}</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                {!found.offers.some((o) => o.status === "ready") ? (
                  <Notice className={cx("mt-3", gu)}>{t("counter.noneReady")}</Notice>
                ) : null}
              </fieldset>

              <label className="flex flex-col gap-1.5">
                <span className={cx("text-sm font-medium", gu)}>
                  {t("counter.bill")}{" "}
                  <span className="font-normal text-stone">{found.billRequired ? `· ${t("counter.billRequired")}` : `(${t("common.optional")})`}</span>
                </span>
                <input
                  ref={billRef}
                  inputMode="numeric"
                  value={bill}
                  onChange={(e) => setBill(e.target.value.replace(/[^\d]/g, "").slice(0, 8))}
                  required={found.billRequired}
                  placeholder="₹"
                  aria-label={t("counter.bill")}
                  className="num h-14 rounded-xl border border-line bg-card px-4 text-xl font-semibold focus:border-ink focus:outline-none"
                />
                {offer?.instantAmount != null ? (
                  <span className={cx("num text-xs", (billNumber ?? 0) > offer.instantAmount ? "font-medium text-approve" : "text-stone", gu)}>
                    {(billNumber ?? 0) > offer.instantAmount
                      ? t("queue.instantOn")
                      : t("queue.instantHint", { amount: formatRupees(offer.instantAmount) })}
                  </span>
                ) : null}
              </label>

              <div className="flex gap-3">
                <Button type="submit" size="lg" variant="accent" className="flex-1" loading={giving} disabled={!canGive}>
                  <Stamp className="size-5" aria-hidden />
                  <span className={gu}>{t("counter.give")}</span>
                </Button>
                <Button type="button" size="lg" variant="secondary" onClick={reset}>
                  <span className={gu}>{t("counter.cancel")}</span>
                </Button>
              </div>
            </form>
          ) : (
            <>
              <PinKeypad onPress={press} disabled={finding} />
              <p className={cx("mt-4 text-center text-sm text-stone", gu)}>{finding ? t("counter.finding") : showPhoneHint ? t("counter.phoneHint") : null}</p>
            </>
          )}
        </div>
      </section>

      <RecentActivity version={activityVersion} onChanged={() => setActivityVersion((v) => v + 1)} />
    </div>
  );
}

/** The four boxes the typed PIN fills. A new `shake` value shakes them (wrong PIN). */
export function PinBoxes({ digits, shake, active, label }: { digits: string; shake: number; active: boolean; label: string }) {
  return (
    <div
      key={shake}
      className={cx("relative mt-5 flex justify-center gap-3", shake > 0 && "pin-shake")}
      role="status"
      aria-live="polite"
      aria-label={`${label}: ${digits.split("").join(" ")}`}
      data-typed={digits}
    >
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={cx(
            "num flex h-[72px] w-[58px] items-center justify-center rounded-2xl text-[40px] font-bold leading-none transition-all",
            digits[i] ? "bg-white text-zinc-900 shadow-[0_6px_0_rgba(0,0,0,0.12)]" : "border-2 border-dashed border-white/50 bg-white/10",
            i === digits.length && active && "border-white",
          )}
        >
          {digits[i] ?? ""}
        </span>
      ))}
    </div>
  );
}

export type PinKey = (typeof KEYS)[number];

/** The counter keypad: 1–9, clear, 0, delete. */
export function PinKeypad({ onPress, disabled }: { onPress: (key: PinKey) => void; disabled?: boolean }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  return (
    <div className="mx-auto grid max-w-sm grid-cols-3 gap-2.5">
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          disabled={disabled}
          onClick={() => onPress(key)}
          aria-label={key === "back" ? t("counter.back") : key === "clear" ? t("counter.clear") : key}
          className={cx(
            "num flex h-16 items-center justify-center rounded-2xl text-2xl font-semibold transition active:scale-95 disabled:opacity-50",
            key === "clear" || key === "back" ? "bg-paper text-stone hover:bg-black/[0.06]" : "border border-line bg-card shadow-[0_2px_0_rgba(0,0,0,0.06)] hover:border-line-strong",
          )}
        >
          {key === "back" ? <Delete className="size-6" aria-hidden /> : key === "clear" ? <span className={cx("text-sm", gu)}>{t("counter.clear")}</span> : key}
        </button>
      ))}
    </div>
  );
}
