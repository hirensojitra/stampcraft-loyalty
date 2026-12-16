"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Download, Gift, Share, Smartphone, X } from "lucide-react";
import type { PublicOffer, PublicReward } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { RewardThumb, offerTitle } from "../stamp-card";
import { Button, Sheet, cx } from "../ui";

/** What a new visitor gets, shown above the sign-in form. */
export function JoinPitch({ offer }: { offer: PublicOffer }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const rewards = offer.rewards.slice(0, 3);

  return (
    <section className="ticket mb-4 overflow-hidden" aria-label={offerTitle(offer, lang)}>
      {offer.welcomeStamps > 0 ? (
        <p className={cx("flex items-center gap-2 bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink", gu)}>
          <Gift className="size-4 shrink-0" aria-hidden />
          {offer.welcomeStamps === 1 ? t("join.welcomeOne") : t("join.welcomeN", { n: offer.welcomeStamps })}
        </p>
      ) : null}
      <div className="px-5 pb-5 pt-4">
        <p className={cx("text-lg font-semibold leading-snug", gu)}>{t("join.title", { n: offer.totalStamps })}</p>
        <ul className="mt-3 flex flex-col gap-2.5">
          {rewards.map((r) => (
            <li key={r.id} className="flex items-center gap-3">
              <RewardThumb reward={r} className="size-12 shrink-0" iconClassName="text-accent" />
              <div className="min-w-0">
                <p className="text-[15px] font-medium leading-snug text-ink">{r.rewardTitle}</p>
                <p className={cx("num text-xs text-stone", gu)}>{t("card.unlockAt", { n: r.stampsRequired })}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const CONFETTI_COLOURS = ["var(--accent)", "#f5b301", "#2bb673", "#3b82f6", "#ec4899", "#ffffff"];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 1.8 + Math.random() * 1.4,
        drift: (Math.random() - 0.5) * 220,
        spin: 360 + Math.random() * 720,
        colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
        w: 6 + Math.random() * 6,
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <i
          key={i}
          style={
            {
              left: `${p.left}%`,
              width: p.w,
              background: p.colour,
              "--delay": `${p.delay}s`,
              "--dur": `${p.dur}s`,
              "--drift": `${p.drift}px`,
              "--spin": `${p.spin}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Big moment when a stamp unlocks a reward. */
export function RewardCelebration({
  reward,
  onRedeem,
  onClose,
}: {
  reward: PublicReward | null;
  onRedeem: () => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  if (!reward) return null;
  return (
    <>
      <Confetti />
      <Sheet open onClose={onClose} title={t("celebrate.title")} closeLabel={t("common.close")}>
        <div className="flex flex-col items-center text-center">
          <div className="reward-pop">
            <RewardThumb reward={reward} className="size-40 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.45)]" iconClassName="text-accent" />
          </div>
          <p className="mt-5 text-[22px] font-semibold leading-tight text-ink">{reward.rewardTitle}</p>
          {reward.rewardNote ? <p className="mt-1.5 text-sm text-stone">{reward.rewardNote}</p> : null}
          <p className={cx("mt-3 text-[15px] leading-relaxed text-stone", gu)}>{t("celebrate.body")}</p>
        </div>
        <div className="mt-6 flex flex-col gap-2">
          <Button size="lg" variant="accent" block onClick={onRedeem}>
            <Gift className="size-5" aria-hidden />
            <span className={gu}>{t("celebrate.redeemNow")}</span>
          </Button>
          <Button size="lg" variant="ghost" block onClick={onClose}>
            <span className={gu}>{t("celebrate.later")}</span>
          </Button>
        </div>
      </Sheet>
    </>
  );
}

/** Confetti only, for a reward handed over. */
export function ConfettiBurst({ show }: { show: boolean }) {
  return show ? <Confetti /> : null;
}

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * After the first stamp: suggest keeping the card on the home screen. Uses the browser's
 * install prompt where there is one (Android Chrome), otherwise shows the iPhone steps.
 */
export function HomeScreenTip({ slug, show }: { slug: string; show: boolean }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const key = `sc_a2hs_${slug}`;
  const [installEvent, setInstallEvent] = useState<InstallPrompt | null>(null);
  const [visible, setVisible] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(key) === "1";
    } catch {
      /* private mode */
    }
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    setVisible(!standalone && !dismissed);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, [key]);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* private mode */
    }
  }

  if (!show || !visible || (!installEvent && !ios)) return null;

  return (
    <div className="ticket mb-4 flex items-start gap-3 px-4 py-3.5">
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent">
        <Smartphone className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cx("text-[15px] font-semibold", gu)}>{t("a2hs.title")}</p>
        {installEvent ? (
          <>
            <p className={cx("mt-0.5 text-sm text-stone", gu)}>{t("a2hs.body")}</p>
            <Button
              size="sm"
              variant="accent"
              className="mt-2.5 h-10"
              onClick={async () => {
                await installEvent.prompt();
                await installEvent.userChoice.catch(() => undefined);
                dismiss();
              }}
            >
              <Download className="size-4" aria-hidden />
              <span className={gu}>{t("a2hs.install")}</span>
            </Button>
          </>
        ) : (
          <p className={cx("mt-0.5 text-sm text-stone", gu)}>
            {t("a2hs.iosBefore")} <Share className="inline size-4 align-[-3px]" aria-label="Share" /> {t("a2hs.iosAfter")}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label={t("a2hs.dismiss")}
        className="-mr-1 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-stone hover:bg-black/[0.05]"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
