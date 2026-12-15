"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Gift, IceCreamCone, RotateCcw, Smartphone, Store, Undo2, UserPlus, X } from "lucide-react";
import {
  DEMO_OFFER,
  DEMO_SHOP,
  DEMO_UNDO_MS,
  cardOf,
  customerOf,
  demoClaim,
  demoHandle,
  demoOffer,
  demoReset,
  demoUndo,
  demoWalkIn,
  pendingOf,
  useDemo,
  type DemoRequest,
  type DemoState,
} from "@/lib/demo";
import { LangToggle, useI18n } from "../i18n-provider";
import { StampCard } from "../stamp-card";
import { Button, cx, useNow, useToast } from "../ui";
import { playChime, unlockAudio } from "../admin/chime";

// ─── Words (English and Gujarati) ─────────────────────────────────────────

const WORDS = {
  en: {
    title: "Live demo",
    local: "Runs only in this browser. Nothing is sent anywhere, no sign-in or OTP.",
    reset: "Start over",
    home: "StampCraft",
    phoneTab: "Customer's phone",
    counterTab: "Shop counter",
    step1: "Tap “Claim visit stamp” on the phone",
    step2: "Accept it at the counter",
    step3: "Watch the stamp land on the card",
    hi: "Hi there 👋",
    claimHint: "Show this at the counter",
    goCounter: "Now accept it at the counter →",
    stamped: "Stamped! Thanks for visiting.",
    rewardGiven: "Enjoy your reward: {reward}",
    declined: "The counter declined this request.",
    corrected: "The shop updated your card.",
    redeemSent: "Reward request sent to the counter.",
    counter: "Counter",
    live: "Live",
    walkIn: "Customer walks in",
    walkInToast: "{name} tapped claim",
    queueEmpty: "No one is waiting. Tap “Claim visit stamp” on the phone, or let a customer walk in.",
    customers: "Customers",
    stampsToday: "Stamps today",
    rewardsToday: "Rewards today",
    stampReq: "Stamp",
    redeemReq: "Reward",
    accept: "Accept",
    decline: "Decline",
    give: "Give reward",
    stampedToast: "{name} stamped",
    rewardToast: "Reward given to {name}",
    declinedToast: "Request declined",
    undo: "Undo",
    undone: "Undone. Back in the queue.",
    today: "Today at the counter",
    accepted: "Accepted",
    declinedLabel: "Declined",
    regulars: "Regulars",
    visits: "{n} visits",
    justNow: "just now",
    minAgo: "{n} min ago",
    resetDone: "Demo reset",
  },
  gu: {
    title: "લાઇવ ડેમો",
    local: "ફક્ત આ બ્રાઉઝરમાં ચાલે છે. કંઈ ક્યાંય મોકલાતું નથી, સાઇન ઇન કે OTP નથી.",
    reset: "ફરી શરૂ કરો",
    home: "StampCraft",
    phoneTab: "ગ્રાહકનો ફોન",
    counterTab: "દુકાનનું કાઉન્ટર",
    step1: "ફોન પર “વિઝિટ સ્ટેમ્પ મેળવો” દબાવો",
    step2: "કાઉન્ટર પર મંજૂર કરો",
    step3: "કાર્ડ પર સ્ટેમ્પ લાગતો જુઓ",
    hi: "નમસ્તે 👋",
    claimHint: "આ સ્ક્રીન કાઉન્ટર પર બતાવો",
    goCounter: "હવે કાઉન્ટર પર મંજૂર કરો →",
    stamped: "સ્ટેમ્પ લાગ્યો! આવવા બદલ આભાર.",
    rewardGiven: "તમારું ઇનામ માણો: {reward}",
    declined: "કાઉન્ટરે આ વિનંતી નામંજૂર કરી.",
    corrected: "દુકાને તમારું કાર્ડ અપડેટ કર્યું.",
    redeemSent: "ઇનામની વિનંતી કાઉન્ટર પર મોકલી.",
    counter: "કાઉન્ટર",
    live: "લાઇવ",
    walkIn: "ગ્રાહક આવ્યા",
    walkInToast: "{name} એ સ્ટેમ્પ માંગ્યો",
    queueEmpty: "કોઈ રાહ જોતું નથી. ફોન પર “વિઝિટ સ્ટેમ્પ મેળવો” દબાવો, અથવા ગ્રાહકને આવવા દો.",
    customers: "ગ્રાહકો",
    stampsToday: "આજના સ્ટેમ્પ",
    rewardsToday: "આજનાં ઇનામ",
    stampReq: "સ્ટેમ્પ",
    redeemReq: "ઇનામ",
    accept: "મંજૂર",
    decline: "નામંજૂર",
    give: "ઇનામ આપો",
    stampedToast: "{name} ને સ્ટેમ્પ આપ્યો",
    rewardToast: "{name} ને ઇનામ આપ્યું",
    declinedToast: "વિનંતી નામંજૂર કરી",
    undo: "પાછું લો",
    undone: "પાછું લીધું. ફરી કતારમાં.",
    today: "આજે કાઉન્ટર પર",
    accepted: "મંજૂર",
    declinedLabel: "નામંજૂર",
    regulars: "નિયમિત ગ્રાહકો",
    visits: "{n} મુલાકાત",
    justNow: "હમણાં",
    minAgo: "{n} મિનિટ પહેલાં",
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
      onPointerDown={() => unlockAudio()}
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
  const card = cardOf(s, s.meId);
  const pending = pendingOf(s, s.meId);
  const me = customerOf(s, s.meId);
  const [pressed, setPressed] = useState<number | null>(null);
  const [banner, setBanner] = useState<{ text: string; tone: "ok" | "bad" | "info" } | null>(null);

  // React to what the counter did with my requests.
  const prev = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    const mine = s.requests.filter((r) => r.customerId === s.meId);
    const now = new Map(mine.map((r) => [r.id, r.status]));
    const before = prev.current;
    prev.current = now;
    if (!before) return;
    for (const r of mine) {
      const was = before.get(r.id);
      if (!was || was === r.status) continue;
      if (was === "PENDING" && r.status === "APPROVED") {
        if (r.type === "STAMP") {
          setPressed(cardOf(s, s.meId).currentStamps);
          setBanner({ text: w("stamped"), tone: "ok" });
          if ("vibrate" in navigator) navigator.vibrate?.([30, 40, 60]);
        } else {
          const reward = demoOffer(lang).rewards.find((x) => x.id === r.rewardId);
          setBanner({ text: w("rewardGiven", { reward: reward?.rewardTitle ?? "" }), tone: "ok" });
        }
      } else if (was === "PENDING" && r.status === "DECLINED") {
        setBanner({ text: w("declined"), tone: "bad" });
      } else if (r.status === "PENDING") {
        setBanner({ text: w("corrected"), tone: "info" });
      }
    }
  }, [s, w]);

  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(id);
  }, [banner]);

  const full = card.currentStamps >= DEMO_OFFER.totalStamps;

  return (
    <div className="mx-auto w-full max-w-[380px]">
      <div className="relative rounded-[32px] border-[6px] border-ink bg-paper shadow-[0_30px_60px_-30px_rgba(24,24,27,0.45)] sm:rounded-[44px] sm:border-[10px]">
        <div className="absolute left-1/2 top-1.5 z-10 h-4 w-20 -translate-x-1/2 rounded-full bg-ink sm:top-2 sm:h-5 sm:w-24" aria-hidden />
        <div className="rounded-[26px] px-3 pb-5 pt-8 sm:rounded-[34px] sm:px-4 sm:pb-6 sm:pt-10 lg:max-h-[720px] lg:min-h-[620px] lg:overflow-y-auto">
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
                  banner.tone === "ok" && "bg-approve text-white",
                  banner.tone === "bad" && "bg-decline text-white",
                  banner.tone === "info" && "bg-ink text-white",
                  gu,
                )}
              >
                {banner.text}
              </p>
            ) : null}
          </div>

          <div className="mt-4">
            <StampCard
              offer={demoOffer(lang)}
              card={card}
              pressedIndex={pressed}
              compact
              renderRewardAction={(reward, state) =>
                state === "ready" ? (
                  <Button
                    variant="accent"
                    className="h-9 px-3"
                    disabled={Boolean(pending)}
                    onClick={() => {
                      demoClaim(s.meId, "REDEEM", reward.id);
                      setBanner({ text: w("redeemSent"), tone: "info" });
                    }}
                  >
                    <Gift className="size-4" aria-hidden />
                    <span className={gu}>{t("card.redeem")}</span>
                  </Button>
                ) : null
              }
            />
          </div>

          <div className="mt-4">
            {pending ? (
              <div className="rounded-2xl border border-accent/40 bg-card px-4 py-4 text-center">
                <p className={cx("inline-flex items-center gap-2 font-medium", gu)}>
                  <span className="ink-pulse" aria-hidden />
                  {t("card.waiting")}
                </p>
                <p className={cx("mt-1 text-sm text-stone", gu)}>{w("claimHint")}</p>
                <button
                  type="button"
                  onClick={onGoCounter}
                  className={cx("mt-3 text-sm font-semibold text-accent underline-offset-4 hover:underline lg:hidden", gu)}
                >
                  {w("goCounter")}
                </button>
              </div>
            ) : full ? (
              <p className={cx("rounded-2xl bg-card px-4 py-4 text-center text-sm text-stone", gu)}>{t("card.full")}</p>
            ) : (
              <Button variant="accent" size="lg" block onClick={() => demoClaim(s.meId, "STAMP")}>
                <span className={gu}>{t("card.claim")}</span>
              </Button>
            )}
          </div>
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

  const queue = s.requests.filter((r) => r.status === "PENDING").sort((a, b) => a.createdAt - b.createdAt);
  const handled = s.requests
    .filter((r) => r.handledAt && isToday(r.handledAt))
    .sort((a, b) => (b.handledAt ?? 0) - (a.handledAt ?? 0))
    .slice(0, 8);
  const stampsToday = s.requests.filter((r) => r.status === "APPROVED" && r.type === "STAMP" && r.handledAt && isToday(r.handledAt)).length;
  const rewardsToday = s.requests.filter((r) => r.status === "APPROVED" && r.type === "REDEEM" && r.handledAt && isToday(r.handledAt)).length;
  const regulars = s.customers
    .filter((c) => c.id !== s.meId)
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 5);

  // Chime for each new request in the queue (not for ones put back by Undo).
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(s.requests.map((r) => r.id));
    if (seen.current) {
      const fresh = queue.some((r) => !seen.current!.has(r.id));
      if (fresh) playChime();
    }
    seen.current = ids;
  }, [s.requests, queue]);

  const nameOf = (r: DemoRequest) => customerOf(s, r.customerId)?.name ?? "";

  function act(r: DemoRequest, action: "approve" | "decline") {
    demoHandle(r.id, action);
    const undo = {
      action: {
        label: w("undo"),
        onClick: () => {
          if (demoUndo(r.id)) toast(w("undone"), "success");
        },
      },
      duration: 10_000,
    };
    if (action === "decline") toast(w("declinedToast"), "neutral", undo);
    else toast(w(r.type === "STAMP" ? "stampedToast" : "rewardToast", { name: nameOf(r) }), "success", undo);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="ticket px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
            <p className={cx("text-lg font-semibold leading-snug", gu)}>
              {w("counter")} · {lang === "gu" ? DEMO_SHOP.nameGu : DEMO_SHOP.name}
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-approve">
              <span className="inline-flex size-2 animate-pulse rounded-full bg-approve" aria-hidden />
              <span className={gu}>{w("live")}</span>
            </p>
          </div>
          <Button
            variant="secondary"
            className="w-full sm:w-auto"
            onClick={() => {
              const name = demoWalkIn();
              if (name) toast(w("walkInToast", { name }));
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

      <div>
        {queue.length === 0 ? (
          <p className={cx("rounded-[var(--radius-ticket)] border border-dashed border-line-strong px-5 py-8 text-center text-sm text-stone", gu)}>
            {w("queueEmpty")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {queue.map((r) => (
              <QueueCard key={r.id} r={r} s={s} now={now} onAct={act} />
            ))}
          </ul>
        )}
      </div>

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
                      r.status === "APPROVED" ? "bg-approve-soft text-approve" : "bg-decline-soft text-decline",
                      gu,
                    )}
                  >
                    {r.status === "APPROVED" ? w("accepted") : w("declinedLabel")}
                  </span>
                  {left > 0 ? (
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

function QueueCard({
  r,
  s,
  now,
  onAct,
}: {
  r: DemoRequest;
  s: DemoState;
  now: number;
  onAct: (r: DemoRequest, action: "approve" | "decline") => void;
}) {
  const w = useWords();
  const { lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const c = customerOf(s, r.customerId);
  const card = cardOf(s, r.customerId);
  const reward = demoOffer(lang).rewards.find((x) => x.id === r.rewardId);
  const mins = Math.floor((now - r.createdAt) / 60_000);
  const isMe = r.customerId === s.meId;
  // Don't let a stale "ready" reward be given twice.
  const canGive =
    r.type === "STAMP" || (!!reward && card.currentStamps >= reward.stampsRequired && !card.redeemedRewardIds.includes(reward.id));

  return (
    <li className={cx("ticket queue-enter overflow-hidden", isMe && "ring-2 ring-accent/50")}>
      <div className="flex items-start gap-4 px-5 py-4">
        <span
          className={cx(
            "inline-flex size-11 shrink-0 items-center justify-center rounded-full",
            r.type === "STAMP" ? "bg-accent/10 text-accent" : "bg-approve-soft text-approve",
          )}
        >
          {r.type === "STAMP" ? <IceCreamCone className="size-5" aria-hidden /> : <Gift className="size-5" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold">{c?.name}</p>
          <p className={cx("mt-0.5 text-sm text-stone", gu)}>
            {r.type === "STAMP" ? w("stampReq") : `${w("redeemReq")}: ${reward?.rewardTitle ?? ""}`} ·{" "}
            <span className="num">
              {card.currentStamps}/{DEMO_OFFER.totalStamps}
            </span>{" "}
            · {mins < 1 ? w("justNow") : w("minAgo", { n: mins })}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-line px-5 py-3">
        <Button variant="decline" onClick={() => onAct(r, "decline")}>
          <X className="size-4" aria-hidden />
          <span className={gu}>{w("decline")}</span>
        </Button>
        <Button variant="approve" onClick={() => onAct(r, "approve")} disabled={!canGive}>
          <Check className="size-4" aria-hidden />
          <span className={gu}>{r.type === "STAMP" ? w("accept") : w("give")}</span>
        </Button>
      </div>
    </li>
  );
}
