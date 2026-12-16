"use client";

import type { CSSProperties } from "react";
import { Gift, PartyPopper, Users } from "lucide-react";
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

/** The reward the customer should be looking at: one ready to claim, else the next one to earn. */
export function focusReward(offer: PublicOffer, card: CardState | null): { reward: PublicReward; state: RewardState } | null {
  const ready = offer.rewards.find((r) => rewardState(r, card) === "ready");
  if (ready) return { reward: ready, state: "ready" };
  const next = offer.rewards.find((r) => rewardState(r, card) === "locked");
  return next ? { reward: next, state: "locked" } : null;
}

/** A reward's photo, or a gift mark when it has none. */
export function RewardThumb({ reward, className, iconClassName }: { reward: PublicReward; className?: string; iconClassName?: string }) {
  return reward.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={reward.imageUrl} alt="" className={cx("reward-thumb object-cover", className)} />
  ) : (
    <span className={cx("reward-thumb reward-thumb-empty inline-flex items-center justify-center", className)} aria-hidden>
      <Gift className={cx("size-1/2", iconClassName)} strokeWidth={1.75} />
    </span>
  );
}

/** The finish line: what's next, how close it is, and that real people get it. */
function GoalStrip({ offer, card, socialProof }: { offer: PublicOffer; card: CardState | null; socialProof?: Record<string, number> }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const focus = focusReward(offer, card);
  if (!focus) return null;
  const { reward, state } = focus;
  const stamps = card?.currentStamps ?? 0;
  const remaining = Math.max(0, reward.stampsRequired - stamps);
  const pct = Math.min(100, Math.round((stamps / reward.stampsRequired) * 100));
  const proof = socialProof?.[reward.id];

  return (
    <div className={cx("goal-strip mx-5 mb-5 p-3.5", state === "ready" && "goal-strip-ready")}>
      <div className="flex items-center gap-3.5">
        <RewardThumb reward={reward} className="size-16 shrink-0" iconClassName="text-accent" />
        <div className="min-w-0 flex-1">
          {state === "ready" ? (
            <>
              <p className={cx("flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent", gu)}>
                <PartyPopper className="size-3.5" aria-hidden />
                {t("goal.readyLabel")}
              </p>
              <p className="mt-0.5 text-[17px] font-semibold leading-snug text-ink">{reward.rewardTitle}</p>
              <p className={cx("mt-0.5 text-sm text-stone", gu)}>{t("goal.readyHint")}</p>
            </>
          ) : (
            <>
              <p className={cx("text-xs font-semibold uppercase tracking-wide text-stone", gu)}>{t("goal.nextLabel")}</p>
              <p className={cx("mt-0.5 text-[17px] font-semibold leading-snug text-ink", gu)}>
                {remaining === 1 ? t("goal.oneMore") : t("goal.nMore", { n: remaining })}
              </p>
              <p className={cx("mt-0.5 line-clamp-2 text-sm text-stone", gu)}>{t("goal.to", { reward: reward.rewardTitle })}</p>
            </>
          )}
        </div>
      </div>
      {state === "locked" ? (
        <div
          className="goal-bar mt-3"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={reward.stampsRequired}
          aria-valuenow={stamps}
          aria-label={t("card.count", { n: stamps, total: reward.stampsRequired })}
        >
          <span style={{ width: `${Math.max(pct, stamps > 0 ? 6 : 0)}%` }} />
        </div>
      ) : null}
      {proof ? (
        <p className={cx("mt-2.5 flex items-center gap-1.5 text-xs text-stone", gu)}>
          <Users className="size-3.5 shrink-0" aria-hidden />
          {t("goal.proof", { n: proof })}
        </p>
      ) : null}
    </div>
  );
}

export function StampCard({
  offer,
  card,
  pressedIndex,
  renderRewardAction,
  children,
  compact,
  socialProof,
}: {
  offer: PublicOffer;
  card: CardState | null;
  /** 1-based slot to animate with the ink-press motion. */
  pressedIndex?: number | null;
  renderRewardAction?: (reward: PublicReward, state: RewardState) => React.ReactNode;
  children?: React.ReactNode;
  compact?: boolean;
  /** Real counts per reward id, shown under the goal. */
  socialProof?: Record<string, number>;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const stamps = card?.currentStamps ?? 0;
  const total = offer.totalStamps;
  const cols = total <= 5 ? total : total <= 8 ? 4 : 5;
  const milestones = new Map(offer.rewards.map((r) => [r.stampsRequired, r]));
  const title = offerTitle(offer, lang);
  const nextSlot = stamps < total ? stamps + 1 : null;

  return (
    <article className="ticket overflow-hidden" aria-label={title}>
      {offer.bannerUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={offer.bannerUrl} alt="" className={cx("w-full object-cover", compact ? "h-24" : "aspect-video")} />
      ) : null}

      <header className="flex items-start justify-between gap-4 px-5 pb-4 pt-5">
        <div className="min-w-0">
          <h2 className={cx("text-xl font-semibold leading-tight text-ink", lang === "gu" && "font-gu")}>{title}</h2>
          {offer.description ? <p className="mt-1.5 text-sm leading-relaxed text-stone">{offer.description}</p> : null}
        </div>
        <div className="shrink-0 text-right">
          <p className="num text-[28px] font-semibold leading-none text-ink">
            {stamps}
            <span className="text-lg font-normal text-muted">/{total}</span>
          </p>
          <p className={cx("mt-1 text-xs text-stone", gu)}>{t("card.stamps")}</p>
        </div>
      </header>

      {compact ? null : <GoalStrip offer={offer} card={card} socialProof={socialProof} />}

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
                  <div
                    className={cx(
                      "stamp-slot",
                      milestone && "stamp-slot-reward",
                      milestone?.imageUrl && "overflow-hidden",
                      n === nextSlot && "stamp-slot-next",
                    )}
                  >
                    {milestone?.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={milestone.imageUrl} alt="" className="absolute inset-0 size-full rounded-[inherit] object-cover" />
                    ) : milestone ? (
                      <Gift className="size-[34%] text-accent/70" strokeWidth={1.75} aria-hidden />
                    ) : (
                      <span className="num text-sm text-muted">{n}</span>
                    )}
                  </div>
                )}
                {milestone && !earned ? (
                  <span
                    className="absolute -bottom-1 -right-1 inline-flex size-5 items-center justify-center rounded-full bg-accent text-accent-ink shadow-sm"
                    aria-hidden
                  >
                    <Gift className="size-3" strokeWidth={2.25} />
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>

        {offer.rewards.length > 0 ? (
          <div className="mt-6">
            <h3 className={cx("text-sm font-medium text-stone", gu)}>{t("card.rewards")}</h3>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {offer.rewards.map((reward) => {
                const state = rewardState(reward, card);
                return (
                  <li key={reward.id} className="flex items-center gap-3 py-3">
                    {reward.imageUrl ? (
                      <span className="relative shrink-0">
                        <RewardThumb reward={reward} className={cx("size-12", state === "redeemed" && "opacity-45 grayscale")} />
                        <span
                          className={cx(
                            "num absolute -bottom-1.5 -right-1.5 inline-flex size-6 items-center justify-center rounded-full border-2 border-card text-[11px] font-semibold",
                            state === "ready" ? "bg-accent text-accent-ink" : "bg-ink text-paper",
                          )}
                          aria-label={t("card.unlockAt", { n: reward.stampsRequired })}
                        >
                          {reward.stampsRequired}
                        </span>
                      </span>
                    ) : (
                      <span
                        className={cx(
                          "num inline-flex size-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold",
                          state === "locked" && "border-line-strong text-stone",
                          state === "ready" && "border-accent bg-accent text-accent-ink",
                          state === "redeemed" && "border-approve bg-approve text-white",
                        )}
                        aria-label={t("card.unlockAt", { n: reward.stampsRequired })}
                      >
                        {reward.stampsRequired}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={cx("text-[15px] leading-snug", state === "redeemed" ? "text-stone" : "text-ink")}>
                        {reward.rewardTitle}
                      </p>
                      <p className={cx("mt-0.5 text-xs", state === "ready" ? "font-semibold text-accent" : state === "redeemed" ? "font-semibold text-approve" : "text-stone", gu)}>
                        {state === "ready"
                          ? t("card.unlocked")
                          : state === "redeemed"
                            ? t("card.redeemed")
                            : reward.stampsRequired - stamps === 1
                              ? t("goal.oneMoreShort")
                              : t("goal.nMoreShort", { n: reward.stampsRequired - stamps })}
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
          <p className={cx("num mt-3 text-xs text-stone", gu)}>{t("card.cycles", { n: card.completedCycles })}</p>
        ) : null}

        {children ? <div className="mt-5">{children}</div> : null}
      </div>
    </article>
  );
}
