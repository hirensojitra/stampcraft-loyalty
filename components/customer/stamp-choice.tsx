"use client";

import { useState } from "react";
import { ChevronRight, Hourglass, Stamp } from "lucide-react";
import { ApiError, api, formatDuration } from "@/lib/api-client";
import type { CardState, OpenChoice, PublicOffer } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Notice, Sheet, cx, useMounted, useNow } from "../ui";

/**
 * The stamp from the last visit, waiting for the customer to pick its card: a banner with the
 * time left, and a sheet with the cards to choose from. After 12 hours the server puts it on the
 * card closest to its reward.
 */
export function StampChoice({
  slug,
  choice,
  offers,
  cards,
  open,
  onOpenChange,
  onChosen,
}: {
  slug: string;
  choice: OpenChoice;
  offers: PublicOffer[];
  cards: Record<string, CardState>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChosen: () => void;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const now = useNow(1000);
  const mounted = useMounted();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const left = Math.max(0, Math.round((Date.parse(choice.until) - now) / 1000));
  const choices = choice.offerIds.map((id) => offers.find((o) => o.id === id)).filter((o): o is PublicOffer => Boolean(o));
  const title = (o: PublicOffer) => (lang === "gu" && o.titleGu ? o.titleGu : o.title);

  async function pick(offer: PublicOffer) {
    setBusy(offer.id);
    setError(null);
    try {
      await api(`/api/public/shops/${slug}/visits/${choice.visitId}`, { body: { offerId: offer.id } });
      onOpenChange(false);
      onChosen();
    } catch (err) {
      setError(err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic"));
      if (err instanceof ApiError && err.code === "CHOICE_CLOSED") onChosen();
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        className="choice-glow flex w-full items-center gap-3.5 rounded-[22px] border-2 border-accent bg-card px-4 py-4 text-left shadow-[0_14px_30px_-20px_var(--accent)]"
        data-choice={choice.visitId}
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-ink">
          <Stamp className="size-6" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cx("block text-[16px] font-semibold leading-snug", gu)}>{t("choice.banner")}</span>
          <span className={cx("num mt-0.5 flex items-center gap-1 text-sm text-stone", gu)}>
            <Hourglass className="size-3.5" aria-hidden />
            {t("choice.left", { time: mounted ? formatDuration(left) : "…" })}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-accent" aria-hidden />
      </button>

      <Sheet open={open} onClose={() => onOpenChange(false)} title={t("choice.title")} closeLabel={t("common.close")}>
        <div className="flex flex-col gap-4 pb-1">
          <p className={cx("text-[15px] leading-relaxed text-stone", gu)}>{t("choice.hint")}</p>
          {error ? <Notice tone="error" className={gu}>{error}</Notice> : null}
          <ul className="flex flex-col gap-2.5">
            {choices.map((o) => {
              const stamps = cards[o.id]?.currentStamps ?? 0;
              const pct = Math.min(100, Math.round((stamps / Math.max(1, o.totalStamps)) * 100));
              const next = o.rewards
                .filter((r) => r.stampsRequired > stamps && !cards[o.id]?.redeemedRewardIds.includes(r.id))
                .sort((a, b) => a.stampsRequired - b.stampsRequired)[0];
              return (
                <li key={o.id} className="rounded-2xl border border-line bg-card px-4 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className={cx("min-w-0 truncate text-[16px] font-semibold", gu)}>{title(o)}</p>
                    <span className="num shrink-0 text-sm font-semibold text-accent">
                      {stamps}/{o.totalStamps}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/[0.07]">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                  </div>
                  {next ? (
                    <p className={cx("num mt-1.5 text-sm text-stone", gu)}>
                      {t("choice.toReward", { n: next.stampsRequired - stamps, reward: next.rewardTitle })}
                    </p>
                  ) : null}
                  <Button className="mt-3" block variant="accent" loading={busy === o.id} disabled={Boolean(busy)} onClick={() => void pick(o)}>
                    <Stamp className="size-4" aria-hidden />
                    <span className={gu}>{t("choice.pick")}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      </Sheet>
    </>
  );
}
