"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Gift, IceCreamCone, KeyRound, RotateCcw, Smartphone, Stamp, Store, Undo2, UserPlus } from "lucide-react";
import {
  DEMO_OFFER,
  DEMO_SHOP,
  DEMO_UNDO_MS,
  cardOf,
  customerOf,
  demoEnsurePin,
  demoFindPin,
  demoGiveReward,
  demoOffer,
  demoReset,
  demoStamp,
  demoUndo,
  demoWalkIn,
  pinDue,
  pinOf,
  readyReward,
  useDemo,
  type DemoRequest,
} from "@/lib/demo";
import { LangToggle, useI18n } from "../i18n-provider";
import { StampCard } from "../stamp-card";
import { Button, Notice, cx, useNow, useToast } from "../ui";
import { PinCard } from "../customer/counter-pin";
import { PinBoxes, PinKeypad, type PinKey } from "../admin/pin-counter";

// ─── Words (English and Gujarati) ─────────────────────────────────────────

const WORDS = {
  en: {
    title: "Live demo",
    local: "Runs only in this browser. Nothing is sent anywhere, no sign-in or OTP.",
    reset: "Start over",
    home: "StampCraft",
    phoneTab: "Customer's phone",
    counterTab: "Shop counter",
    step1: "The phone shows a 4-digit PIN",
    step2: "Type it on the counter keypad",
    step3: "Give the stamp and watch it land",
    hi: "Hi there 👋",
    goCounter: "Now type this PIN at the counter →",
    stamped: "Stamped! Thanks for visiting.",
    rewardGiven: "Enjoy your reward: {reward}",
    corrected: "The shop updated your card.",
    counter: "Counter",
    walkIn: "Customer walks in",
    walkInToast: "{name} is at the counter with PIN {pin}",
    noneWaiting: "Every regular's card is full. Start over to play again.",
    customers: "Customers",
    stampsToday: "Stamps today",
    rewardsToday: "Rewards today",
    stampReq: "Stamp",
    redeemReq: "Reward",
    giveReward: "Give reward: {reward}",
    rewardDone: "Reward given to {name}",
    undo: "Undo",
    undone: "Undone.",
    today: "Today at the counter",
    accepted: "Given",
    undoneLabel: "Undone",
    regulars: "Regulars",
    visits: "{n} visits",
    resetDone: "Demo reset",
  },
  gu: {
    title: "લાઇવ ડેમો",
    local: "ફક્ત આ બ્રાઉઝરમાં ચાલે છે. કંઈ ક્યાંય મોકલાતું નથી, સાઇન ઇન કે OTP નથી.",
    reset: "ફરી શરૂ કરો",
    home: "StampCraft",
    phoneTab: "ગ્રાહકનો ફોન",
    counterTab: "દુકાનનું કાઉન્ટર",
    step1: "ફોન પર 4 અંકનો PIN દેખાય છે",
    step2: "કાઉન્ટરના કીપેડ પર લખો",
    step3: "સ્ટેમ્પ આપો અને કાર્ડ પર લાગતો જુઓ",
    hi: "નમસ્તે 👋",
    goCounter: "હવે આ PIN કાઉન્ટર પર લખો →",
    stamped: "સ્ટેમ્પ લાગ્યો! આવવા બદલ આભાર.",
    rewardGiven: "તમારું ઇનામ માણો: {reward}",
    corrected: "દુકાને તમારું કાર્ડ અપડેટ કર્યું.",
    counter: "કાઉન્ટર",
    walkIn: "ગ્રાહક આવ્યા",
    walkInToast: "{name} કાઉન્ટર પર છે, PIN {pin}",
    noneWaiting: "બધા નિયમિત ગ્રાહકોનાં કાર્ડ ભરાઈ ગયાં. ફરી રમવા ફરી શરૂ કરો.",
    customers: "ગ્રાહકો",
    stampsToday: "આજના સ્ટેમ્પ",
    rewardsToday: "આજનાં ઇનામ",
    stampReq: "સ્ટેમ્પ",
    redeemReq: "ઇનામ",
    giveReward: "ઇનામ આપો: {reward}",
    rewardDone: "{name} ને ઇનામ આપ્યું",
    undo: "પાછું લો",
    undone: "પાછું લીધું.",
    today: "આજે કાઉન્ટર પર",
    accepted: "આપ્યું",
    undoneLabel: "પાછું લીધું",
    regulars: "નિયમિત ગ્રાહકો",
    visits: "{n} મુલાકાત",
    resetDone: "ડેમો ફરી શરૂ થયો",
  },
} as const;

type WordKey = keyof (typeof WORDS)["en"];

function useWords() {
  const { lang } = useI18n();
  return useCallback(
    (key: WordKey, vars?: Record<string, string | number>) => {
      let s: string = WORDS[lang][key];
      for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );
}

const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const isToday = (ms: number) => new Date(ms).toDateString() === new Date().toDateString();

// ─── Demo shell ────────────────────────────────────────────────────────────

export function DemoApp({ embed = false, initialView = "phone" }: { embed?: boolean; initialView?: "phone" | "counter" }) {
  const w = useWords();
  const { lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [mounted, setMounted] = useState(false);
  const [view, setView] = useState<"phone" | "counter">(initialView);
  useEffect(() => setMounted(true), []);

  return (
    <div
      className={cx("min-h-dvh", embed && "min-h-0")}
      style={{ ["--accent" as string]: DEMO_SHOP.accent }}
    >
      <header className={cx("border-b border-line bg-paper/90 backdrop-blur", !embed && "sticky top-0 z-30")}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
          {!embed ? (
            <Link href="/" className="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-ink hover:bg-black/[0.04]">
              <ArrowLeft className="size-4" aria-hidden />
              {w("home")}
            </Link>
          ) : null}
          <div className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-auto">
            <p className={cx("flex items-center gap-2 text-[15px] font-semibold", gu)}>
              <span className="inline-flex size-2 shrink-0 rounded-full bg-accent" aria-hidden />
              {w("title")} · {lang === "gu" ? DEMO_SHOP.nameGu : DEMO_SHOP.name}
            </p>
            <p className={cx("text-xs text-stone", gu)}>{w("local")}</p>
          </div>
          <LangToggle className="ml-auto h-10 sm:ml-0" />
          <Button
            variant="secondary"
            className="h-10 px-3"
            aria-label={w("reset")}
            onClick={() => {
              demoReset();
              toast(w("resetDone"));
            }}
          >
            <RotateCcw className="size-4" aria-hidden />
            <span className={cx("hidden min-[380px]:inline", gu)}>{w("reset")}</span>
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-10 pt-5 sm:px-6">
        <ol className={cx("mb-5 grid gap-2 text-[13px] text-stone sm:grid-cols-3 sm:text-sm", gu)}>
          {(["step1", "step2", "step3"] as const).map((k, i) => (
            <li key={k} className="flex items-center gap-2.5 rounded-xl border border-line bg-card px-3 py-2 sm:py-2.5">
              <span className="num inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">
                {i + 1}
              </span>
              {w(k)}
            </li>
          ))}
        </ol>

        {/* Phones: two tabs. Wider screens: side by side. */}
        <div role="tablist" aria-label={w("title")} className="mb-4 grid grid-cols-2 gap-1 rounded-full border border-line bg-card p-1 lg:hidden">
          {(
            [
              ["phone", w("phoneTab"), Smartphone],
              ["counter", w("counterTab"), Store],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className={cx(
                "inline-flex h-11 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-2 text-[13px] font-medium transition-colors min-[380px]:text-sm",
                view === key ? "bg-ink text-white" : "text-stone hover:text-ink",
                gu,
              )}
            >
              <Icon className="hidden size-4 shrink-0 min-[360px]:block" aria-hidden />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {mounted ? (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
            <section aria-label={w("phoneTab")} className={cx("min-w-0", view !== "phone" && "hidden lg:block")}>
              <PhonePane onGoCounter={() => setView("counter")} />
            </section>
            <section aria-label={w("counterTab")} className={cx("min-w-0", view !== "counter" && "hidden lg:block")}>
              <CounterPane />
            </section>
          </div>
        ) : (
          <div className="h-[640px] animate-pulse rounded-3xl bg-black/[0.03]" aria-hidden />
        )}
      </div>
    </div>
  );
}

// ─── Customer's phone ─────────────────────────────────────────────────────

function PhonePane({ onGoCounter }: { onGoCounter: () => void }) {
  const w = useWords();
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const s = useDemo();
  const now = useNow(1000);
  const card = cardOf(s, s.meId);
  const me = customerOf(s, s.meId);
  const pin = pinOf(s, s.meId, now);
  const due = pinDue(s, s.meId);
  const [pressed, setPressed] = useState<number | null>(null);
  const [banner, setBanner] = useState<{ text: string; tone: "ok" | "info" } | null>(null);

  // A PIN whenever something is due; a new one when it runs out or was used.
  useEffect(() => {
    if (due !== Boolean(pin)) demoEnsurePin(s.meId);
  }, [due, pin, s.meId]);

  // React to what the counter did on my card.
  const prev = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    const mine = s.requests.filter((r) => r.customerId === s.meId);
    const nowMap = new Map(mine.map((r) => [r.id, r.status]));
    const before = prev.current;
    prev.current = nowMap;
    if (!before) return;
    for (const r of mine) {
      const was = before.get(r.id);
      if (was === r.status) continue;
      if (!was && r.status === "APPROVED") {
        if (r.type === "STAMP") {
          setPressed(cardOf(s, s.meId).currentStamps);
          setBanner({ text: w("stamped"), tone: "ok" });
          if ("vibrate" in navigator) navigator.vibrate?.([30, 40, 60]);
        } else {
          const reward = demoOffer(lang).rewards.find((x) => x.id === r.rewardId);
          setBanner({ text: w("rewardGiven", { reward: reward?.rewardTitle ?? "" }), tone: "ok" });
        }
      } else if (r.status === "REVERSED") {
        setBanner({ text: w("corrected"), tone: "info" });
      }
    }
  }, [s, w, lang]);

  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(id);
  }, [banner]);

  return (
    <div className="mx-auto w-full max-w-[380px]">
      <div className="relative rounded-[32px] border-[6px] border-ink bg-paper shadow-[0_30px_60px_-30px_rgba(24,24,27,0.45)] sm:rounded-[44px] sm:border-[10px]">
        <div className="absolute left-1/2 top-1.5 z-10 h-4 w-20 -translate-x-1/2 rounded-full bg-ink sm:top-2 sm:h-5 sm:w-24" aria-hidden />
        <div className="rounded-[26px] px-3 pb-5 pt-8 sm:rounded-[34px] sm:px-4 sm:pb-6 sm:pt-10 lg:max-h-[760px] lg:min-h-[620px] lg:overflow-y-auto">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-accent text-white">
              <IceCreamCone className="size-6" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className={cx("text-[17px] font-semibold leading-tight", gu)}>{lang === "gu" ? DEMO_SHOP.nameGu : DEMO_SHOP.name}</p>
              <p className={cx("text-sm text-stone", gu)}>{lang === "gu" ? DEMO_SHOP.taglineGu : DEMO_SHOP.tagline}</p>
            </div>
          </div>

          <p className={cx("mt-5 text-[15px] text-stone", gu)}>
            {w("hi")} <span className="num text-xs">· {t("card.visits", { n: me?.visits ?? 0 })}</span>
          </p>

          <div aria-live="polite" className="min-h-0">
            {banner ? (
              <p
                className={cx(
                  "sheet-enter mt-3 rounded-xl px-4 py-3 text-sm font-medium",
                  banner.tone === "ok" ? "bg-approve text-white" : "bg-ink text-white",
                  gu,
                )}
              >
                {banner.text}
              </p>
            ) : null}
          </div>

          {due ? (
            <div className="mt-4">
              <PinCard pin={pin?.pin ?? null} expiresAt={pin ? new Date(pin.expiresAt).toISOString() : null} />
              <button
                type="button"
                onClick={onGoCounter}
                className={cx("mt-2 block w-full py-2 text-center text-sm font-semibold text-accent underline-offset-4 hover:underline lg:hidden", gu)}
              >
                {w("goCounter")}
              </button>
            </div>
          ) : null}

          <div className="mt-4">
            <StampCard offer={demoOffer(lang)} card={card} pressedIndex={pressed} compact />
          </div>

          {!due ? <p className={cx("mt-4 rounded-2xl bg-card px-4 py-4 text-center text-sm text-stone", gu)}>{t("card.full")}</p> : null}
          {card.completedCycles > 0 ? (
            <p className={cx("mt-3 text-center text-sm text-stone", gu)}>{t("card.cycles", { n: card.completedCycles })}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ─── Shop counter ─────────────────────────────────────────────────────────

function CounterPane() {
  const w = useWords();
  const { lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const toast = useToast();
  const now = useNow(1000);
  const s = useDemo();
  const [walkIn, setWalkIn] = useState<{ pin: string; n: number } | null>(null);

  const given = s.requests.filter((r) => r.status === "APPROVED" && r.handledAt && isToday(r.handledAt));
  const handled = s.requests
    .filter((r) => r.handledAt && isToday(r.handledAt))
    .sort((a, b) => (b.handledAt ?? 0) - (a.handledAt ?? 0))
    .slice(0, 8);
  const stampsToday = given.filter((r) => r.type === "STAMP").length;
  const rewardsToday = given.filter((r) => r.type === "REDEEM").length;
  const regulars = s.customers
    .filter((c) => c.id !== s.meId)
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 5);
  const nameOf = (r: DemoRequest) => customerOf(s, r.customerId)?.name ?? "";

  return (
    <div className="flex flex-col gap-5">
      <div className="ticket px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <p className={cx("min-w-0 basis-full text-lg font-semibold leading-snug sm:flex-1 sm:basis-auto", gu)}>
            {w("counter")} · {lang === "gu" ? DEMO_SHOP.nameGu : DEMO_SHOP.name}
          </p>
          <Button
            variant="secondary"
            className="w-full sm:w-auto"
            onClick={() => {
              const who = demoWalkIn();
              if (!who) return toast(w("noneWaiting"));
              toast(w("walkInToast", who));
              setWalkIn((v) => ({ pin: who.pin, n: (v?.n ?? 0) + 1 }));
            }}
          >
            <UserPlus className="size-4" aria-hidden />
            <span className={gu}>{w("walkIn")}</span>
          </Button>
        </div>
        <dl className="mt-4 grid grid-cols-3 divide-x divide-line rounded-xl border border-line [&>div]:min-w-0">
          {(
            [
              ["customers", s.customers.length],
              ["stampsToday", stampsToday],
              ["rewardsToday", rewardsToday],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="px-2.5 py-2.5 sm:px-3">
              <dt className={cx("text-xs text-stone", gu)}>{w(k)}</dt>
              <dd className="num mt-0.5 text-xl font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <DemoKeypad walkIn={walkIn} />

      <div className="grid grid-cols-1 gap-5 [&>section]:min-w-0">
        <section aria-label={w("today")}>
          <h3 className={cx("text-[15px] font-semibold", gu)}>{w("today")}</h3>
          <ul className="mt-2 divide-y divide-line rounded-[var(--radius-ticket)] border border-line bg-card">
            {handled.map((r) => {
              const left = Math.ceil(((r.handledAt ?? 0) + DEMO_UNDO_MS - now) / 1000);
              return (
                <li key={r.id} className="flex items-center gap-2 px-3 py-2.5 text-sm sm:gap-3 sm:px-4">
                  <span className="num w-14 shrink-0 text-stone sm:w-16">{timeFmt.format(new Date(r.handledAt!))}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {nameOf(r)} <span className={cx("text-stone", gu)}>· {r.type === "STAMP" ? w("stampReq") : w("redeemReq")}</span>
                  </span>
                  <span
                    className={cx(
                      "rounded-full px-2 py-0.5 text-xs font-semibold",
                      r.status === "APPROVED" ? "bg-approve-soft text-approve" : "bg-black/[0.06] text-stone",
                      gu,
                    )}
                  >
                    {r.status === "APPROVED" ? w("accepted") : w("undoneLabel")}
                  </span>
                  {r.status === "APPROVED" && left > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (demoUndo(r.id)) toast(w("undone"), "success");
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2 text-xs font-medium hover:border-line-strong"
                    >
                      <Undo2 className="size-3.5" aria-hidden />
                      <span className={gu}>{w("undo")}</span>
                      <span className="num text-stone">{left}s</span>
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label={w("regulars")}>
          <h3 className={cx("text-[15px] font-semibold", gu)}>{w("regulars")}</h3>
          <ul className="mt-2 divide-y divide-line rounded-[var(--radius-ticket)] border border-line bg-card">
            {regulars.map((c) => {
              const card = cardOf(s, c.id);
              return (
                <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className={cx("num text-xs text-stone", gu)}>
                      {c.phone} · {w("visits", { n: c.visits })}
                    </span>
                  </span>
                  <span className="flex gap-1" aria-label={`${card.currentStamps}/${DEMO_OFFER.totalStamps}`}>
                    {Array.from({ length: DEMO_OFFER.totalStamps }, (_, i) => (
                      <span key={i} className={cx("size-2.5 rounded-full", i < card.currentStamps ? "bg-accent" : "bg-line-strong/60")} />
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

/** The counter keypad, as in the real app: type the PIN, check who it is, give the stamp or reward. */
function DemoKeypad({ walkIn }: { walkIn: { pin: string; n: number } | null }) {
  const w = useWords();
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const s = useDemo();
  const [digits, setDigits] = useState("");
  const [found, setFound] = useState<string | null>(null);
  const [done, setDone] = useState<{ requestId: string; title: string; sub: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const typing = useRef<ReturnType<typeof setTimeout>[]>([]);

  const reset = useCallback(() => {
    typing.current.forEach(clearTimeout);
    typing.current = [];
    setDigits("");
    setFound(null);
    setDone(null);
    setError(null);
  }, []);

  const lookup = useCallback(
    (pin: string) => {
      const id = demoFindPin(pin);
      if (id) {
        setFound(id);
        return;
      }
      setError(t("err.PIN_UNKNOWN"));
      setShake((n) => n + 1);
      setTimeout(() => setDigits(""), 450);
    },
    [t],
  );

  const press = useCallback(
    (key: PinKey) => {
      if (found || done) return;
      if (key === "clear") return setDigits("");
      if (key === "back") return setDigits((d) => d.slice(0, -1));
      if (digits.length >= 4) return;
      setError(null);
      const next = digits + key;
      setDigits(next);
      if (next.length === 4) lookup(next);
    },
    [digits, found, done, lookup],
  );

  // Typing on a keyboard works too.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key as PinKey);
      else if (e.key === "Backspace") press("back");
      else if (e.key === "Escape") reset();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, reset]);

  // A walk-in reads out their PIN: it types itself in, one digit at a time.
  useEffect(() => {
    if (!walkIn) return;
    reset();
    walkIn.pin.split("").forEach((_, i) => {
      typing.current.push(
        setTimeout(() => {
          const part = walkIn.pin.slice(0, i + 1);
          setDigits(part);
          if (part.length === 4) lookup(part);
        }, 180 * (i + 1)),
      );
    });
  }, [walkIn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back to the keypad a while after giving.
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(reset, 8000);
    return () => clearTimeout(id);
  }, [done, reset]);

  const customer = found ? customerOf(s, found) : null;
  const card = found ? cardOf(s, found) : null;
  const reward = card ? readyReward(card) : null;
  const rewardTitle = reward ? (demoOffer(lang).rewards.find((r) => r.id === reward.id)?.rewardTitle ?? reward.rewardTitle) : "";
  const offerTitle = lang === "gu" ? DEMO_OFFER.titleGu! : DEMO_OFFER.title;

  function giveStamp() {
    if (!found || !customer) return;
    const id = demoStamp(found);
    if (!id) return;
    const after = cardOf(s, found).currentStamps + 1;
    setDone({ requestId: id, title: t("counter.done", { name: customer.name }), sub: t("counter.doneCard", { n: after, total: DEMO_OFFER.totalStamps, card: offerTitle }) });
  }

  function giveReward() {
    if (!found || !customer || !reward) return;
    const id = demoGiveReward(found, reward.id);
    if (!id) return;
    setDone({ requestId: id, title: w("rewardDone", { name: customer.name }), sub: rewardTitle });
  }

  return (
    <section className="ticket overflow-hidden" aria-label={t("counter.title")}>
      <div className="pin-card relative overflow-hidden px-6 pb-6 pt-5 text-accent-ink">
        <span aria-hidden className="pin-blob pin-blob-a" />
        <h2 className={cx("relative flex items-center gap-2 text-xl font-semibold tracking-tight", gu)}>
          <KeyRound className="size-5" aria-hidden />
          {t("counter.title")}
        </h2>
        <p className={cx("relative mt-1 text-[15px] opacity-90", gu)}>{t("counter.hint")}</p>
        <PinBoxes digits={digits} shake={shake} active={!found && !done} label={t("counter.pinLabel")} />
      </div>

      <div className="px-5 py-5 sm:px-6">
        {error ? (
          <Notice tone="error" className={cx("mb-4", gu)}>
            {error}
          </Notice>
        ) : null}

        {done ? (
          <div className="flex flex-col items-center py-2 text-center" role="status">
            <span className="pin-pop flex size-16 items-center justify-center rounded-full bg-approve text-white shadow-lg">
              <Check className="size-9" strokeWidth={3} aria-hidden />
            </span>
            <p className={cx("mt-4 text-xl font-semibold", gu)}>{done.title}</p>
            <p className={cx("num mt-1 text-[15px] text-stone", gu)}>{done.sub}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button size="lg" className="min-w-48" onClick={reset}>
                <span className={gu}>{t("counter.next")}</span>
              </Button>
              <Button
                size="lg"
                variant="secondary"
                onClick={() => {
                  demoUndo(done.requestId);
                  reset();
                }}
              >
                <span className={gu}>{w("undo")}</span>
              </Button>
            </div>
          </div>
        ) : customer && card ? (
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-3.5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-accent-ink">
                {customer.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{customer.name}</p>
                <p className={cx("num text-sm text-stone", gu)}>
                  {customer.phone} · {t("counter.visits", { n: customer.visits })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-accent bg-accent/[0.08] px-4 py-3 ring-1 ring-accent">
              <Stamp className="size-5 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={cx("block truncate text-[15px] font-medium", gu)}>{offerTitle}</span>
                <span className="mt-1.5 flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07]">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${(card.currentStamps / DEMO_OFFER.totalStamps) * 100}%` }} />
                  </span>
                  <span className={cx("num shrink-0 text-xs text-stone", gu)}>
                    {t("counter.stamps", { n: card.currentStamps, total: DEMO_OFFER.totalStamps })}
                  </span>
                </span>
              </span>
            </div>
            <div className="flex flex-col gap-2.5">
              {card.currentStamps < DEMO_OFFER.totalStamps ? (
                <Button size="lg" variant="accent" onClick={giveStamp}>
                  <Stamp className="size-5" aria-hidden />
                  <span className={gu}>{t("counter.give")}</span>
                </Button>
              ) : null}
              {reward ? (
                <Button size="lg" variant="approve" onClick={giveReward}>
                  <Gift className="size-5" aria-hidden />
                  <span className={gu}>{w("giveReward", { reward: rewardTitle })}</span>
                </Button>
              ) : null}
              <Button size="lg" variant="secondary" onClick={reset}>
                <span className={gu}>{t("counter.cancel")}</span>
              </Button>
            </div>
          </div>
        ) : (
          <PinKeypad onPress={press} />
        )}
      </div>
    </section>
  );
}
