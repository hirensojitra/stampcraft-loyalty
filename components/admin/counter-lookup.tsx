"use client";

import { useState } from "react";
import { BadgeCheck, Search } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import type { CardState, PublicOffer, ShopWinItem, WinItem } from "@/lib/types";
import { SourceBadge, spacedCode } from "./winners";
import { useI18n } from "../i18n-provider";
import { offerTitle } from "../stamp-card";
import { Button, Field, Input, Notice, cx, useToast } from "../ui";

interface LookupResult {
  phone: string;
  offers: PublicOffer[];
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

  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));

  async function find(target = phone) {
    setBusy("find");
    setError(null);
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

  async function award(offerId: string, type: "STAMP", rewardId?: string) {
    if (!result?.customer) return;
    const key = `${offerId}:${rewardId ?? type}`;
    setBusy(key);
    setError(null);
    try {
      const res = await api<{ card: CardState; requestId: string; wins?: WinItem[] }>(`/api/merchant/customers/${result.customer.id}/award`, {
        body: { offerId, type, rewardId: rewardId ?? null },
      });
      setResult((r) =>
        r?.customer
          ? {
              ...r,
              customer: {
                ...r.customer,
                totalVisits: r.customer.totalVisits + (type === "STAMP" ? 1 : 0),
                cards: { ...r.customer.cards, [offerId]: res.card },
                wins: [
                  ...r.customer.wins,
                  ...(res.wins ?? []).map((w) => ({ ...w, customer: { id: r.customer!.id, name: r.customer!.name, phone: r.customer!.phone }, redeemedBy: null, undoUntil: null })),
                ],
              },
            }
          : r,
      );
      toast(res.wins?.length ? t("lookup.stampedWon", { reward: res.wins.map((w) => w.rewardTitle).join(", ") }) : t("lookup.stamped"), "success", {
        action: { label: t("queue.undo"), onClick: () => void undoAward(res.requestId, offerId, type) },
        duration: 10_000,
      });
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(null);
    }
  }

  /** Takes a counter stamp or redemption back off the card. */
  async function undoAward(requestId: string, offerId: string, type: "STAMP") {
    try {
      const res = await api<{ card: CardState | null }>(`/api/merchant/requests/${requestId}/undo`, { body: {} });
      setResult((r) =>
        r?.customer
          ? {
              ...r,
              customer: {
                ...r.customer,
                totalVisits: Math.max(0, r.customer.totalVisits - (type === "STAMP" ? 1 : 0)),
                cards: res.card ? { ...r.customer.cards, [offerId]: res.card } : r.customer.cards,
              },
            }
          : r,
      );
      toast(t("lookup.undone"), "success");
      if (type === "STAMP") void find(result?.phone);
    } catch (err) {
      toast(describe(err), "error");
    }
  }

  return (
    <section className="ticket p-5" aria-labelledby="lookup-title">
      <h2 id="lookup-title" className={cx("text-lg font-semibold", gu)}>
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
          <p className="text-[17px] font-semibold">{result.customer.name}</p>
          <p className="mt-0.5 flex items-center gap-2 text-sm text-stone">
            <span className="num">{formatPhone(result.customer.phone)}</span>
            {result.customer.verified ? <BadgeCheck className="size-4 text-approve" aria-label={t("queue.verified")} /> : null}
            <span className={cx("num", gu)}>{t("queue.visits", { n: result.customer.totalVisits })}</span>
          </p>

          {result.customer.wins.length ? (
            <div className="mt-4">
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

          <ul className="mt-4 flex flex-col gap-4">
            {result.offers.map((offer) => {
              const card = result.customer!.cards[offer.id] ?? null;
              const stamps = card?.currentStamps ?? 0;
              const next = offer.rewards.find((r) => r.stampsRequired > stamps);
              return (
                <li key={offer.id} className="rounded-xl border border-line p-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className={cx("font-medium", lang === "gu" && offer.titleGu && "font-gu")}>{offerTitle(offer, lang)}</p>
                    <p className="num text-sm text-stone">
                      {stamps}/{offer.totalStamps}
                    </p>
                  </div>
                  <div className="mt-3 flex flex-col gap-2">
                    <Button
                      variant="approve"
                      block
                      disabled={Boolean(busy)}
                      loading={busy === `${offer.id}:STAMP`}
                      onClick={() => void award(offer.id, "STAMP")}
                    >
                      <span className={gu}>{t("lookup.addStamp")}</span>
                    </Button>
                    {next ? (
                      <p className={cx("text-xs text-muted", gu)}>{t("lookup.nextReward", { n: next.stampsRequired - stamps, reward: next.rewardTitle })}</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
