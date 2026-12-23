"use client";

import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Check, Gift, Hourglass, ShieldAlert, Sparkles, Stamp, Tickets } from "lucide-react";
import { formatDuration } from "@/lib/api-client";
import { formatRupees } from "@/lib/stamp-rules";
import { ticketRange } from "@/lib/lucky-draw-input";
import type { CardState, DrawTicketsGiven, WinItem } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Notice, Textarea, cx } from "../ui";

/** A card as the counter sees it for one customer. */
export interface CounterCard {
  id: string;
  title: string;
  titleGu: string | null;
  totalStamps: number;
  stamps: number;
  status: "ready" | "wait" | "full";
  waitSeconds: number;
  instantAmount: number | null;
}

export interface GivenStamp {
  requestId: string;
  offerId: string;
  offerTitle: string;
  offerTitleGu: string | null;
  totalStamps: number;
  card: CardState;
  wins: WinItem[];
  scratchCards: number;
  drawTickets: DrawTicketsGiven[];
}

export interface StampsDone {
  customerName: string;
  stamps: GivenStamp[];
}

export interface GiveRequest {
  offerIds: string[];
  billAmount: number | null;
  key: string;
  overrideReason: string | null;
}

/** A fresh id per tap, so the server stamps once even if the request is sent twice. */
export const newStampKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * The shared "who, which card, what bill" form used after a PIN and on the number screen.
 * One bill stamps one card unless the shop chose "all ready cards"; with two or more ready
 * cards nothing is picked for the staff in one-card mode, so the right card is a conscious choice.
 */
export function StampGiver({
  customer,
  cards,
  billRequired,
  stampsPerBill,
  canOverride = false,
  confirmCustomer = false,
  giving,
  error,
  onGive,
  onCancel,
}: {
  customer: { name: string; phoneLast4: string; totalVisits: number; verified?: boolean };
  cards: CounterCard[];
  billRequired: boolean;
  stampsPerBill: "ONE" | "ALL";
  /** Owner on the number screen: may skip the wait and bill rules with a reason. */
  canOverride?: boolean;
  /** Number screen: staff must confirm the person in front of them is this customer. */
  confirmCustomer?: boolean;
  giving: boolean;
  error: string | null;
  onGive: (req: GiveRequest) => void;
  onCancel: () => void;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const multi = stampsPerBill === "ALL";
  const ready = cards.filter((c) => c.status === "ready");
  const [picked, setPicked] = useState<string[]>(() => (multi ? ready.map((c) => c.id) : ready.length === 1 ? [ready[0].id] : []));
  const [bill, setBill] = useState("");
  const [confirmed, setConfirmed] = useState(!confirmCustomer);
  const [overriding, setOverriding] = useState(false);
  const [reason, setReason] = useState("");
  const billRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef(newStampKey());

  useEffect(() => {
    const timer = setTimeout(() => billRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, []);

  const title = (c: { title: string; titleGu: string | null }) => (lang === "gu" && c.titleGu ? c.titleGu : c.title);
  const selectable = (c: CounterCard) => c.status === "ready" || (overriding && c.status === "wait");
  const billNumber = bill ? Number(bill) : null;
  const chosen = cards.filter((c) => picked.includes(c.id));
  const instant = chosen.find((c) => c.instantAmount != null)?.instantAmount ?? null;
  const reasonOk = !overriding || reason.trim().length >= 3;
  const canGive = chosen.length > 0 && confirmed && reasonOk && (!billRequired || overriding || (billNumber ?? 0) > 0);

  function toggle(c: CounterCard) {
    if (!selectable(c)) return;
    setPicked((p) => (multi ? (p.includes(c.id) ? p.filter((id) => id !== c.id) : [...p, c.id]) : [c.id]));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canGive || giving) return;
    onGive({ offerIds: picked, billAmount: billNumber || null, key: keyRef.current, overrideReason: overriding ? reason.trim() : null });
  }

  // A refused stamp may be fixed and sent again: that's a new tap.
  useEffect(() => {
    if (error) keyRef.current = newStampKey();
  }, [error]);

  return (
    <form className="flex flex-col gap-5" onSubmit={submit}>
      <div className="flex items-center gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-accent-ink">
          {customer.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate text-lg font-semibold">
            {customer.name}
            {customer.verified ? <BadgeCheck className="size-4 shrink-0 text-approve" aria-label={t("queue.verified")} /> : null}
          </p>
          <p className={cx("num text-sm text-stone", gu)}>
            •••• {customer.phoneLast4} · {t("counter.visits", { n: customer.totalVisits })}
          </p>
        </div>
      </div>

      {confirmCustomer ? (
        <label
          className={cx(
            "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-[15px] transition-colors",
            confirmed ? "border-approve/40 bg-approve-soft/60" : "border-line bg-paper",
            gu,
          )}
        >
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1 size-4 accent-[var(--accent)]" />
          <span>{t("stamp.confirmCustomer", { name: customer.name, last4: customer.phoneLast4 })}</span>
        </label>
      ) : null}

      <fieldset>
        <legend className={cx("mb-2 text-sm font-medium", gu)}>
          {cards.length > 1 ? t(multi ? "stamp.chooseCards" : "stamp.chooseOneCard") : t("stamp.card")}
        </legend>
        {cards.length > 1 ? <p className={cx("-mt-1 mb-2 text-xs text-stone", gu)}>{t(multi ? "stamp.ruleAll" : "stamp.ruleOne")}</p> : null}
        <div role={multi ? "group" : "radiogroup"} className="flex flex-col gap-2">
          {cards.map((c) => {
            const selected = picked.includes(c.id);
            const can = selectable(c);
            return (
              <button
                key={c.id}
                type="button"
                role={multi ? "checkbox" : "radio"}
                aria-checked={selected}
                disabled={!can}
                onClick={() => toggle(c)}
                className={cx(
                  "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                  selected ? "border-accent bg-accent/[0.08] ring-1 ring-accent" : "border-line bg-card hover:border-line-strong",
                  !can && "opacity-60",
                )}
              >
                <span
                  aria-hidden
                  className={cx(
                    "grid size-5 shrink-0 place-items-center border-2 transition-colors",
                    multi ? "rounded-md" : "rounded-full",
                    selected ? "border-accent bg-accent text-accent-ink" : "border-line-strong",
                  )}
                >
                  {selected ? <Check className="size-3" strokeWidth={3} /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx("block truncate text-[15px] font-medium", gu)}>{title(c)}</span>
                  <span className="mt-1.5 flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07]">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (c.stamps / c.totalStamps) * 100)}%` }} />
                    </span>
                    <span className={cx("num shrink-0 text-xs text-stone", gu)}>{t("counter.stamps", { n: c.stamps, total: c.totalStamps })}</span>
                  </span>
                </span>
                {c.status === "wait" ? (
                  <span className={cx("num flex shrink-0 items-center gap-1 text-xs font-medium text-stone", gu)}>
                    <Hourglass className="size-3.5" aria-hidden />
                    {t("counter.statusWait", { time: formatDuration(c.waitSeconds) })}
                  </span>
                ) : c.status === "full" ? (
                  <span className={cx("shrink-0 text-xs font-medium text-stone", gu)}>{t("counter.statusFull")}</span>
                ) : null}
              </button>
            );
          })}
        </div>
        {!ready.length && !overriding ? <Notice className={cx("mt-3", gu)}>{t("counter.noneReady")}</Notice> : null}
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className={cx("text-sm font-medium", gu)}>
          {t("counter.bill")}{" "}
          <span className="font-normal text-stone">{billRequired && !overriding ? `· ${t("counter.billRequired")}` : `(${t("common.optional")})`}</span>
        </span>
        <input
          ref={billRef}
          inputMode="numeric"
          value={bill}
          onChange={(e) => setBill(e.target.value.replace(/[^\d]/g, "").slice(0, 8))}
          required={billRequired && !overriding}
          placeholder="₹"
          aria-label={t("counter.bill")}
          className="num h-14 rounded-xl border border-line bg-card px-4 text-xl font-semibold focus:border-ink focus:outline-none"
        />
        {instant != null ? (
          <span className={cx("num text-xs", (billNumber ?? 0) > instant ? "font-medium text-approve" : "text-stone", gu)}>
            {(billNumber ?? 0) > instant ? t("queue.instantOn") : t("queue.instantHint", { amount: formatRupees(instant) })}
          </span>
        ) : null}
      </label>

      {canOverride ? (
        overriding ? (
          <div className="flex flex-col gap-2 rounded-xl border border-[#efdcb8] bg-warn-soft px-4 py-3">
            <p className={cx("flex items-center gap-2 text-sm font-semibold text-[#7a4a0c]", gu)}>
              <ShieldAlert className="size-4" aria-hidden />
              {t("stamp.overrideTitle")}
            </p>
            <p className={cx("text-sm text-[#7a4a0c]", gu)}>{t("stamp.overrideHint")}</p>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 200))}
              placeholder={t("stamp.overrideReason")}
              aria-label={t("stamp.overrideReason")}
              className={gu}
            />
            <button
              type="button"
              onClick={() => {
                setOverriding(false);
                setReason("");
                setPicked((p) => p.filter((id) => cards.find((c) => c.id === id)?.status === "ready"));
              }}
              className={cx("self-start text-sm font-medium text-stone underline underline-offset-4", gu)}
            >
              {t("stamp.overrideCancel")}
            </button>
          </div>
        ) : cards.some((c) => c.status === "wait") || billRequired ? (
          <button
            type="button"
            onClick={() => setOverriding(true)}
            className={cx("self-start text-sm font-medium text-stone underline-offset-4 hover:text-ink hover:underline", gu)}
          >
            {t("stamp.overrideOpen")}
          </button>
        ) : null
      ) : null}

      {error ? <Notice tone="error" className={gu}>{error}</Notice> : null}

      <div className="flex gap-3">
        <Button type="submit" size="lg" variant="accent" className="flex-1" loading={giving} disabled={!canGive}>
          <Stamp className="size-5" aria-hidden />
          <span className={gu}>{chosen.length > 1 ? t("stamp.giveN", { n: chosen.length }) : t("counter.give")}</span>
        </Button>
        <Button type="button" size="lg" variant="secondary" onClick={onCancel}>
          <span className={gu}>{t("counter.cancel")}</span>
        </Button>
      </div>
    </form>
  );
}

/** "Stamp given": every card stamped, any reward reached, and undo. */
export function StampDoneView({
  done,
  undoing,
  onNext,
  onUndo,
}: {
  done: StampsDone;
  undoing: boolean;
  onNext: () => void;
  onUndo: () => void;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const title = (s: GivenStamp) => (lang === "gu" && s.offerTitleGu ? s.offerTitleGu : s.offerTitle);
  return (
    <div className="flex flex-col items-center py-2 text-center" role="status">
      <span className="pin-pop flex size-16 items-center justify-center rounded-full bg-approve text-white shadow-lg">
        <Check className="size-9" strokeWidth={3} aria-hidden />
      </span>
      <p className={cx("mt-4 text-xl font-semibold", gu)}>{t("counter.done", { name: done.customerName })}</p>
      {done.stamps.map((s) => (
        <p key={s.requestId} className={cx("num mt-1 text-[15px] text-stone", gu)}>
          {t("counter.doneCard", { n: s.card.currentStamps, total: s.totalStamps, card: title(s) })}
        </p>
      ))}
      {done.stamps.flatMap((s) => s.wins).map((w) => (
        <p key={w.id} className={cx("mt-3 flex items-center gap-2 rounded-full bg-accent/10 px-4 py-2 text-sm font-semibold text-accent", gu)}>
          <Gift className="size-4" aria-hidden />
          {t("counter.doneWin", { reward: w.rewardTitle })}
        </p>
      ))}
      {done.stamps.some((s) => s.scratchCards > 0) ? (
        <p className={cx("mt-2 flex items-center gap-2 text-sm font-medium text-stone", gu)}>
          <Sparkles className="size-4" aria-hidden />
          {t("counter.doneScratch")}
        </p>
      ) : null}
      {done.stamps.flatMap((s) => s.drawTickets ?? []).map((g) => (
        <p key={g.drawId} className={cx("mt-2 flex items-center gap-2 text-sm font-semibold text-accent", gu)}>
          <Tickets className="size-4" aria-hidden />
          {t("draw.counterGot", { n: g.last - g.first + 1, range: ticketRange(g.first, g.last) })}
        </p>
      ))}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button size="lg" className="min-w-56" onClick={onNext} autoFocus>
          <span className={gu}>{t("counter.next")}</span>
        </Button>
        <Button size="lg" variant="secondary" loading={undoing} onClick={onUndo}>
          <span className={gu}>{t("queue.undo")}</span>
        </Button>
      </div>
    </div>
  );
}
