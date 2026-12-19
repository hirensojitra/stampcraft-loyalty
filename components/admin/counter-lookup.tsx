"use client";

import { useState } from "react";
import { PhoneOff, Search } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import type { CardState, PublicOffer, ShopWinItem } from "@/lib/types";
import { SourceBadge, spacedCode } from "./winners";
import { useI18n } from "../i18n-provider";
import { Button, Field, Input, Notice, cx, useToast } from "../ui";
import { announceCounterChange } from "./counter-overview";
import { StampDoneView, StampGiver, type CounterCard, type GiveRequest, type StampsDone } from "./stamp-giver";

interface LookupResult {
  phone: string;
  offers: PublicOffer[];
  statuses: CounterCard[];
  billRequired: boolean;
  stampsPerBill: "ONE" | "ALL";
  canOverride: boolean;
  customer: {
    id: string;
    name: string;
    phone: string;
    verified: boolean;
    totalVisits: number;
    cards: Record<string, CardState>;
    wins: ShopWinItem[];
  } | null;
}

export function CounterLookup() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [giving, setGiving] = useState(false);
  const [giveError, setGiveError] = useState<string | null>(null);
  const [done, setDone] = useState<StampsDone | null>(null);
  const [undoing, setUndoing] = useState(false);

  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));

  function clear() {
    setResult(null);
    setDone(null);
    setGiveError(null);
    setError(null);
    setPhone("");
  }

  async function find(target = phone) {
    setBusy("find");
    setError(null);
    setGiveError(null);
    setDone(null);
    try {
      setResult(await api<LookupResult>(`/api/merchant/customers/lookup?phone=${encodeURIComponent(target)}`));
    } catch (err) {
      setResult(null);
      setError(describe(err));
    } finally {
      setBusy(null);
    }
  }

  async function create() {
    if (!result) return;
    setBusy("create");
    setError(null);
    try {
      await api("/api/merchant/customers", { body: { name, phone: result.phone } });
      setName("");
      await find(result.phone);
    } catch (err) {
      setError(describe(err));
      setBusy(null);
    }
  }

  /** Hands over a reward the customer has won. */
  async function redeemWin(win: ShopWinItem) {
    setBusy(win.id);
    setError(null);
    try {
      await api("/api/merchant/winners/redeem", { body: { id: win.id } });
      setResult((r) => (r?.customer ? { ...r, customer: { ...r.customer, wins: r.customer.wins.filter((w) => w.id !== win.id) } } : r));
      toast(t("win.redeemed", { reward: win.rewardTitle, name: win.customer.name }), "success", {
        action: {
          label: t("queue.undo"),
          onClick: () =>
            void api(`/api/merchant/winners/${win.id}`, { method: "DELETE" })
              .then(() => find(result?.phone))
              .catch((err) => toast(describe(err), "error")),
        },
        duration: 10_000,
      });
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(null);
    }
  }

  /** Same rules as the PIN: the screen only sends the chosen cards, the bill and a one-time key. */
  async function give(req: GiveRequest) {
    if (!result?.customer) return;
    setGiving(true);
    setGiveError(null);
    try {
      const res = await api<StampsDone>(`/api/merchant/customers/${result.customer.id}/award`, { body: req });
      setDone(res);
      announceCounterChange();
      if ("vibrate" in navigator) navigator.vibrate?.(30);
    } catch (err) {
      setGiveError(describe(err));
    } finally {
      setGiving(false);
    }
  }

  async function undo() {
    if (!done) return;
    setUndoing(true);
    try {
      for (const stamp of done.stamps) await api<{ card: CardState | null }>(`/api/merchant/requests/${stamp.requestId}/undo`, { body: {} });
      toast(t("lookup.undone"), "success");
      announceCounterChange();
      await find(result?.phone);
    } catch (err) {
      toast(describe(err), "error");
    } finally {
      setUndoing(false);
    }
  }

  return (
    <section className="ticket p-5" aria-labelledby="lookup-title">
      <h2 id="lookup-title" className={cx("flex items-center gap-2 text-lg font-semibold", gu)}>
        <PhoneOff className="size-5 text-stone" aria-hidden />
        {t("lookup.title")}
      </h2>
      <p className={cx("mt-1 text-sm leading-relaxed text-stone", gu)}>{t("lookup.hint")}</p>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void find();
        }}
      >
        <Input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
          placeholder={t("lookup.phone")}
          aria-label={t("lookup.phone")}
          className="num"
        />
        <Button type="submit" variant="secondary" loading={busy === "find"} aria-label={t("lookup.find")} className="shrink-0 px-3.5">
          <Search className="size-4" aria-hidden />
        </Button>
      </form>

      {error ? <Notice tone="error" className={cx("mt-3", gu)}>{error}</Notice> : null}

      {result && !result.customer ? (
        <form
          className="mt-4 flex flex-col gap-3 border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <p className={cx("text-sm text-stone", gu)}>{t("lookup.notFound")}</p>
          <Field label={t("lookup.name")}>
            {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} />}
          </Field>
          <Button type="submit" loading={busy === "create"} disabled={name.trim().length < 2}>
            <span className={gu}>{t("lookup.create")}</span>
          </Button>
        </form>
      ) : null}

      {result?.customer ? (
        <div className="mt-4 border-t border-line pt-4">
          {done ? (
            <StampDoneView done={done} undoing={undoing} onNext={clear} onUndo={() => void undo()} />
          ) : (
            <StampGiver
              key={result.customer.id}
              customer={{
                name: result.customer.name,
                phoneLast4: result.customer.phone.slice(-4),
                totalVisits: result.customer.totalVisits,
                verified: result.customer.verified,
              }}
              cards={result.statuses}
              billRequired={result.billRequired}
              stampsPerBill={result.stampsPerBill}
              canOverride={result.canOverride}
              confirmCustomer
              giving={giving}
              error={giveError}
              onGive={(req) => void give(req)}
              onCancel={clear}
            />
          )}

          {result.customer.wins.length && !done ? (
            <div className="mt-6 border-t border-line pt-4">
              <p className={cx("text-sm font-medium", gu)}>{t("lookup.readyRewards")}</p>
              <ul className="mt-2 flex flex-col gap-2">
                {result.customer.wins.map((w) => (
                  <li key={w.id} className="rounded-xl border border-approve/30 bg-approve-soft/40 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <SourceBadge source={w.source} />
                        <p className="mt-1 font-medium">{w.rewardTitle}</p>
                      </div>
                      <span className="num shrink-0 font-mono text-sm font-semibold tracking-[0.1em]">{spacedCode(w.claimCode)}</span>
                    </div>
                    <Button variant="accent" block className="mt-2.5" loading={busy === w.id} disabled={Boolean(busy)} onClick={() => void redeemWin(w)}>
                      <span className={gu}>{t("win.redeem")}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
