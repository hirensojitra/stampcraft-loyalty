"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Hourglass, KeyRound, Maximize2, ShieldCheck, X } from "lucide-react";
import { ApiError, api, formatDuration } from "@/lib/api-client";
import { useI18n } from "../i18n-provider";
import { cx, useMounted, useNow, useScrollLock } from "../ui";

interface PinView {
  pin: string | null;
  expiresAt: string | null;
  nextIn: number | null;
  reason: "wait" | "full" | "off" | null;
  /** Cards this PIN can stamp now (older servers don't send it). */
  readyCards?: { title: string; titleGu: string | null }[];
  stampsPerBill?: "ONE" | "ALL";
}

const PIN_SECONDS = 300;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The customer's counter PIN. Shown only while one of their cards can take a stamp; it
 * changes every 5 minutes, and a new one comes after each stamp.
 */
export function CounterPin({ slug, version }: { slug: string; version: number }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const now = useNow(1000);
  const mounted = useMounted();
  const [view, setView] = useState<(PinView & { at: number }) | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const res = await api<PinView>(`/api/public/shops/${slug}/pin`);
      setView({ ...res, at: Date.now() });
      setFailed(false);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) setFailed(true);
    } finally {
      loading.current = false;
    }
  }, [slug]);

  // Load now, after every stamp (version), and when the phone comes back to the page.
  useEffect(() => {
    void load();
  }, [load, version]);
  useEffect(() => {
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [load]);

  const secondsLeft = view?.expiresAt ? Math.max(0, (Date.parse(view.expiresAt) - now) / 1000) : null;
  const waitLeft = view?.nextIn != null ? Math.max(0, view.nextIn - (now - view.at) / 1000) : null;

  // Time for a new PIN, or the wait is over: ask again.
  useEffect(() => {
    if ((secondsLeft !== null && secondsLeft <= 1) || (waitLeft !== null && waitLeft <= 0)) void load();
  }, [secondsLeft !== null && secondsLeft <= 1, waitLeft !== null && waitLeft <= 0, load]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed && !view) {
    return (
      <div className="ticket flex items-center justify-between gap-3 px-4 py-3">
        <p className={cx("text-sm text-stone", gu)}>{t("err.generic")}</p>
        <button type="button" onClick={() => void load()} className={cx("h-11 text-sm font-medium text-accent", gu)}>
          {t("pin.retry")}
        </button>
      </div>
    );
  }

  // No PIN: the next stamp isn't due yet, or nothing can take a stamp.
  if (view && !view.pin) {
    if (view.reason === "wait" && waitLeft !== null) {
      return (
        <div className="ticket flex items-center gap-3.5 px-4 py-4" role="status" data-pin-state="wait">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            <Hourglass className="pin-sand size-5" aria-hidden />
          </span>
          <p className={cx("num text-[15px] font-medium leading-snug", gu)}>
            {t("pin.nextIn", { time: mounted ? formatDuration(waitLeft) : "…" })}
          </p>
        </div>
      );
    }
    return null;
  }

  const cards = view?.readyCards ?? [];
  return (
    <div className="flex flex-col gap-2">
      <PinCard pin={view?.pin ?? null} expiresAt={view?.expiresAt ?? null} />
      {view?.pin && cards.length > 1 ? (
        <p className={cx("px-1 text-sm leading-relaxed text-stone", gu)} data-pin-cards>
          {t(view.stampsPerBill === "ALL" ? "pin.cardsAll" : "pin.cardsOne", {
            cards: cards.map((c) => (lang === "gu" && c.titleGu ? c.titleGu : c.title)).join(", "),
          })}
        </p>
      ) : null}
    </div>
  );
}

/** The PIN itself: four tiles, a countdown ring, and a full-screen view. Also used by the demo. */
export function PinCard({ pin, expiresAt }: { pin: string | null; expiresAt: string | null }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const now = useNow(1000);
  const mounted = useMounted();
  const [big, setBig] = useState(false);
  useScrollLock(big);
  const secondsLeft = expiresAt ? Math.max(0, (Date.parse(expiresAt) - now) / 1000) : null;

  // Keep the screen on while the PIN is shown big.
  useEffect(() => {
    if (!big || !pin) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      void lock?.release().catch(() => undefined);
    };
  }, [big, pin]);

  const digits = pin ? pin.split("") : null;
  const progress = secondsLeft !== null ? secondsLeft / PIN_SECONDS : 1;
  const ring = 2 * Math.PI * 15;

  return (
    <section
      className="pin-card relative overflow-hidden rounded-[28px] px-5 pb-5 pt-4 text-accent-ink shadow-[0_18px_40px_-22px_var(--accent)]"
      aria-labelledby="pin-title"
      data-pin={pin ?? ""}
    >
      <span aria-hidden className="pin-blob pin-blob-a" />
      <span aria-hidden className="pin-blob pin-blob-b" />

      <div className="relative flex items-center justify-between gap-2">
        <h2 id="pin-title" className={cx("flex items-center gap-2 text-[15px] font-semibold", gu)}>
          <KeyRound className="size-[18px]" aria-hidden />
          {t("pin.title")}
        </h2>
        {digits ? (
          <button
            type="button"
            onClick={() => setBig(true)}
            className={cx("inline-flex h-9 items-center gap-1.5 rounded-full bg-white/20 px-3 text-xs font-semibold backdrop-blur-sm hover:bg-white/30", gu)}
          >
            <Maximize2 className="size-3.5" aria-hidden />
            {t("pin.showBig")}
          </button>
        ) : null}
      </div>
      <p className={cx("relative mt-1 text-sm opacity-90", gu)}>{t("pin.hint")}</p>

      <div className="relative mt-4 flex justify-center gap-2.5" role="img" aria-label={digits ? t("pin.aria", { digits: digits.join(" ") }) : t("pin.loading")}>
        {(digits ?? ["", "", "", ""]).map((d, i) => (
          <span
            key={`${pin ?? "x"}-${i}`}
            aria-hidden
            className={cx(
              "num flex h-[78px] w-[62px] items-center justify-center rounded-2xl bg-white text-[44px] font-bold leading-none text-zinc-900 shadow-[0_6px_0_rgba(0,0,0,0.12)]",
              digits ? "pin-flip" : "pin-skeleton",
            )}
            style={{ animationDelay: `${i * 80}ms` }}
          >
            {d}
          </span>
        ))}
      </div>

      <div className={cx("num relative mt-4 flex items-center justify-center gap-2 whitespace-nowrap text-sm font-semibold", gu)}>
        <svg viewBox="0 0 36 36" className="size-6 -rotate-90" aria-hidden>
          <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={ring}
            strokeDashoffset={ring * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear"
          />
        </svg>
        {digits && mounted && secondsLeft !== null ? t("pin.changesIn", { time: mmss(secondsLeft) }) : t("pin.loading")}
      </div>
      <p className={cx("relative mt-1.5 flex items-center justify-center gap-1 text-center text-xs opacity-85", gu)}>
        <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
        {t("pin.secure")}
      </p>

      {big && digits && mounted
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t("pin.aria", { digits: digits.join(" ") })}
              className="pin-big fixed inset-0 z-50 overflow-y-auto overscroll-contain text-accent-ink"
              onClick={() => setBig(false)}
            >
              {/* min-h-full keeps it centred, and lets it scroll on a phone held sideways. */}
              <div className="flex min-h-full flex-col items-center justify-center gap-8 px-6 py-8">
                <p className={cx("text-lg font-semibold", gu)}>{t("pin.hint")}</p>
                <div className="flex gap-3">
                  {digits.map((d, i) => (
                    <span
                      key={i}
                      className="num flex h-[30vw] max-h-40 w-[20vw] max-w-28 items-center justify-center rounded-3xl bg-white text-[18vw] font-bold text-zinc-900 shadow-[0_10px_0_rgba(0,0,0,0.15)] sm:text-8xl"
                    >
                      {d}
                    </span>
                  ))}
                </div>
                <p className={cx("num text-base font-medium", gu)}>{secondsLeft !== null ? t("pin.changesIn", { time: mmss(secondsLeft) }) : null}</p>
                <button type="button" className="inline-flex size-12 items-center justify-center rounded-full bg-white/20" aria-label={t("common.close")}>
                  <X className="size-6" aria-hidden />
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
