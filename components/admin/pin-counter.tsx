"use client";

import { useCallback, useEffect, useState } from "react";
import { Delete, KeyRound } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import type { RealtimeEvent } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Notice, cx, useToast } from "../ui";
import { RecentActivity } from "./recent-activity";
import { announceCounterChange } from "./counter-overview";
import { StampDoneView, StampGiver, type CounterCard, type GiveRequest, type StampsDone } from "./stamp-giver";

interface Lookup {
  customer: { name: string; phoneLast4: string; totalVisits: number };
  offers: CounterCard[];
  billRequired: boolean;
  stampsPerBill: "ONE" | "ALL";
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
  const [giving, setGiving] = useState(false);
  const [done, setDone] = useState<StampsDone | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [activityVersion, setActivityVersion] = useState(0);

  const describe = useCallback((err: unknown) => (err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic")), [t]);

  const reset = useCallback(() => {
    setDigits("");
    setFound(null);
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

  async function give(req: GiveRequest) {
    setGiving(true);
    setError(null);
    try {
      const res = await api<StampsDone>("/api/merchant/pin/stamp", { body: { pin: digits, ...req } });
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
      for (const stamp of done.stamps) await api(`/api/merchant/requests/${stamp.requestId}/undo`, { body: {} });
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
          {error && !found ? (
            <Notice tone="error" className={cx("mb-4", gu)}>
              {error}
            </Notice>
          ) : null}

          {done ? (
            <StampDoneView done={done} undoing={undoing} onNext={reset} onUndo={() => void undo()} />
          ) : found ? (
            <StampGiver
              customer={found.customer}
              cards={found.offers}
              billRequired={found.billRequired}
              stampsPerBill={found.stampsPerBill}
              giving={giving}
              error={error}
              onGive={(req) => void give(req)}
              onCancel={reset}
            />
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
