"use client";

import { useState } from "react";
import { BadgeCheck, Search } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import type { CardState, PublicOffer } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { offerTitle, rewardState } from "../stamp-card";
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

  async function award(offerId: string, type: "STAMP" | "REDEEM", rewardId?: string) {
    if (!result?.customer) return;
    const key = `${offerId}:${rewardId ?? type}`;
    setBusy(key);
    setError(null);
    try {
      const res = await api<{ card: CardState; requestId: string }>(`/api/merchant/customers/${result.customer.id}/award`, {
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
              },
            }
          : r,
      );
      toast(type === "STAMP" ? t("lookup.stamped") : t("lookup.redeemed"), "success", {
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
  async function undoAward(requestId: string, offerId: string, type: "STAMP" | "REDEEM") {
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

          <ul className="mt-4 flex flex-col gap-4">
            {result.offers.map((offer) => {
              const card = result.customer!.cards[offer.id] ?? null;
              const stamps = card?.currentStamps ?? 0;
              const ready = offer.rewards.filter((r) => rewardState(r, card) === "ready");
              const full = stamps >= offer.totalStamps && ready.length > 0;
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
                      disabled={full || Boolean(busy)}
                      loading={busy === `${offer.id}:STAMP`}
                      onClick={() => void award(offer.id, "STAMP")}
                    >
                      <span className={gu}>{t("lookup.addStamp")}</span>
                    </Button>
                    {ready.map((r) => (
                      <Button
                        key={r.id}
                        variant="accent"
                        block
                        disabled={Boolean(busy)}
                        loading={busy === `${offer.id}:${r.id}`}
                        onClick={() => void award(offer.id, "REDEEM", r.id)}
                        className="h-auto min-h-11 py-2 text-left"
                      >
                        <span className={gu}>{t("lookup.redeem", { reward: r.rewardTitle })}</span>
                      </Button>
                    ))}
                    {ready.length === 0 ? <p className={cx("text-xs text-muted", gu)}>{t("lookup.noReward")}</p> : null}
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
