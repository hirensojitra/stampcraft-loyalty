"use client";

import type { CSSProperties } from "react";
import { Gift } from "lucide-react";
import { StampIcon } from "./stamp-icon";
import { cx } from "./ui";
import { useI18n } from "./i18n-provider";
import type { CardState, PublicOffer, PublicReward } from "@/lib/types";

// Each seal lands at a slightly different angle, like a hand-pressed rubber stamp.
const ROTATIONS = [-9, 7, -4, 12, -13, 3, -7, 10, -2, 8, -11, 5, -6, 13, -3, 9, -10, 4, -8, 6];

export type RewardState = "locked" | "ready" | "redeemed";

export function rewardState(reward: PublicReward, card: CardState | null): RewardState {
  const stamps = card?.currentStamps ?? 0;
  if (card?.redeemedRewardIds.includes(reward.id)) return "redeemed";
  return stamps >= reward.stampsRequired ? "ready" : "locked";
}

export function offerTitle(offer: Pick<PublicOffer, "title" | "titleGu">, lang: "en" | "gu") {
  return lang === "gu" && offer.titleGu ? offer.titleGu : offer.title;
}

export function StampCard({
  offer,
  card,
  pressedIndex,
  renderRewardAction,
  children,
  compact,
}: {
  offer: PublicOffer;
  card: CardState | null;
  /** 1-based slot to animate with the ink-press motion. */
  pressedIndex?: number | null;
  renderRewardAction?: (reward: PublicReward, state: RewardState) => React.ReactNode;
  children?: React.ReactNode;
  compact?: boolean;
}) {
  const { t, lang } = useI18n();
  const stamps = card?.currentStamps ?? 0;
  const total = offer.totalStamps;
  const cols = total <= 5 ? total : total <= 8 ? 4 : 5;
  const milestones = new Map(offer.rewards.map((r) => [r.stampsRequired, r]));
  const title = offerTitle(offer, lang);

  return (
    <article className="ticket overflow-hidden" aria-label={title}>
      {offer.bannerUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={offer.bannerUrl} alt="" className={cx("w-full object-cover", compact ? "h-24" : "h-32")} />
      ) : null}

      <header className="flex items-start justify-between gap-4 px-5 pb-5 pt-5">
        <div className="min-w-0">
          <h2 className={cx("text-xl font-semibold leading-tight text-ink", lang === "gu" && "font-gu")}>{title}</h2>
          {offer.description ? <p className="mt-1.5 text-sm leading-relaxed text-stone">{offer.description}</p> : null}
        </div>
        <div className="shrink-0 text-right">
          <p className="num text-[28px] font-semibold leading-none text-ink">
            {stamps}
            <span className="text-lg font-normal text-muted">/{total}</span>
          </p>
          <p className={cx("mt-1 text-xs text-stone", lang === "gu" && "font-gu")}>{t("card.stamps")}</p>
        </div>
      </header>

      <div className="ticket-perforation" aria-hidden />

      <div className="px-5 pb-5 pt-6">
        <ol
          className="grid gap-3"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          aria-label={t("card.count", { n: stamps, total })}
        >
          {Array.from({ length: total }, (_, i) => {
            const n = i + 1;
            const earned = n <= stamps;
            const milestone = milestones.get(n);
            const rot = `${ROTATIONS[i % ROTATIONS.length]}deg`;
            return (
              <li key={n} className="relative mx-auto w-full max-w-[64px]">
                {earned ? (
                  <div
                    className={cx("stamp-seal", pressedIndex === n && "stamp-press")}
                    style={{ ["--seal-rot" as string]: rot } as CSSProperties}
                  >
                    <StampIcon name={offer.stampIcon} className="size-[42%]" strokeWidth={2} />
                  </div>
                ) : (
                  <div className={cx("stamp-slot", milestone && "border-accent/50")}>
                    {milestone ? (
                      <Gift className="size-[34%] text-accent/70" strokeWidth={1.75} aria-hidden />
                    ) : (
                      <span className="num text-sm text-muted">{n}</span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {offer.rewards.length > 0 ? (
          <div className="mt-6">
            <h3 className={cx("text-sm font-medium text-stone", lang === "gu" && "font-gu")}>{t("card.rewards")}</h3>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {offer.rewards.map((reward) => {
                const state = rewardState(reward, card);
                return (
                  <li key={reward.id} className="flex items-center gap-3 py-3">
                    <span
                      className={cx(
                        "num inline-flex size-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold",
                        state === "locked" && "border-line-strong text-stone",
                        state === "ready" && "border-accent bg-accent text-accent-ink",
                        state === "redeemed" && "border-line text-muted line-through",
                      )}
                      aria-label={t("card.unlockAt", { n: reward.stampsRequired })}
                    >
                      {reward.stampsRequired}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cx("text-[15px] leading-snug", state === "redeemed" ? "text-muted" : "text-ink")}>
                        {reward.rewardTitle}
                      </p>
                      <p className={cx("mt-0.5 text-xs text-stone", lang === "gu" && "font-gu")}>
                        {state === "ready"
                          ? t("card.unlocked")
                          : state === "redeemed"
                            ? t("card.redeemed")
                            : t("card.unlockAt", { n: reward.stampsRequired })}
                      </p>
                    </div>
                    {renderRewardAction ? renderRewardAction(reward, state) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {card && card.completedCycles > 0 ? (
          <p className={cx("num mt-3 text-xs text-stone", lang === "gu" && "font-gu")}>
            {t("card.cycles", { n: card.completedCycles })}
          </p>
        ) : null}

        {children ? <div className="mt-5">{children}</div> : null}
      </div>
    </article>
  );
}
