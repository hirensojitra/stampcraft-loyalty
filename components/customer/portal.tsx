"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { describeRule, offerRule } from "@/lib/stamp-rules";
import { Check, Hourglass, Star } from "lucide-react";
import { api, formatDuration } from "@/lib/api-client";
import { skinProps } from "@/lib/color";
import { SKINS } from "@/lib/skins";
import type { CustomerView, RealtimeEvent, ScratchResult, WinItem } from "@/lib/types";
import { LangToggle, useI18n } from "../i18n-provider";
import { StampCard } from "../stamp-card";
import { Button, Notice, Sheet, cx, useMounted, useNow, useToast } from "../ui";
import { ShopFooter } from "./shop-footer";
import { NameForm, VerifyForm } from "./verify-form";
import { ConfettiBurst, HomeScreenTip, JoinPitch } from "./card-extras";
import { LuckyDrawTab, LuckyDrawTeaser } from "./lucky-draw";
import { ticketRange } from "@/lib/lucky-draw-input";
import { MenuView, ScratchTab, TabBar, WinCelebration, WinnersTab, shopTabs, type TabId } from "./modules";
import { categoryIcon } from "@/lib/categories";
import { CounterPin } from "./counter-pin";
import { StampChoice } from "./stamp-choice";

type UntilMap = Record<string, number>;

const toUntil = (cooldowns: Record<string, number>): UntilMap =>
  Object.fromEntries(Object.entries(cooldowns).map(([k, s]) => [k, Date.now() + s * 1000]));

export function CustomerPortal({ initialView }: { initialView: CustomerView }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const now = useNow(1000);
  const mounted = useMounted();

  const [view, setView] = useState(initialView);
  const [cooldownUntil, setCooldownUntil] = useState<UntilMap>(() => toUntil(initialView.cooldowns));
  /** Bumped after each stamp or correction, so the counter PIN reloads. */
  const [pinVersion, setPinVersion] = useState(0);
  const [pressed, setPressed] = useState<{ offerId: string; index: number } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  /** The "which card gets your stamp?" sheet. */
  const [choiceOpen, setChoiceOpen] = useState(false);
  const [celebrate, setCelebrate] = useState<WinItem | null>(null);
  const [burst, setBurst] = useState(false);
  const refreshing = useRef(false);

  const { shop } = view;
  const gu = lang === "gu" ? "font-gu" : "";
  const shopName = lang === "gu" && shop.nameGu ? shop.nameGu : shop.name;
  const verified = Boolean(view.customer);
  const tabs = shopTabs(view);
  const [tab, setTab] = useState<TabId>(() => (tabs.includes("stamp") ? "stamp" : tabs.includes("scratch") ? "scratch" : (tabs[0] ?? "stamp")));
  const activeTab: TabId = tabs.includes(tab) ? tab : (tabs[0] ?? "stamp");
  const readyWins = view.wins.filter((w) => w.status === "PENDING").length;

  /** Adds or updates one of this customer's wins; cancelled ones disappear. */
  const upsertWin = useCallback((win: WinItem) => {
    setView((v) => {
      const rest = v.wins.filter((w) => w.id !== win.id);
      return { ...v, wins: win.status === "CANCELLED" ? rest : [win, ...rest].sort((a, b) => b.wonAt.localeCompare(a.wonAt)) };
    });
  }, []);

  const onScratched = useCallback(
    (result: ScratchResult) => {
      setView((v) => ({ ...v, scratchCards: v.scratchCards.filter((c) => c.id !== result.id) }));
      if (result.win) {
        upsertWin(result.win);
        setBurst(true);
        setTimeout(() => setBurst(false), 3600);
      }
    },
    [upsertWin],
  );

  const applyView = useCallback((next: CustomerView) => {
    setView(next);
    setCooldownUntil(toUntil(next.cooldowns));
  }, []);

  /** Set when a refresh is asked for while one is running: it runs once more after. */
  const refreshAgain = useRef(false);
  const refresh = useCallback(async () => {
    if (refreshing.current) {
      refreshAgain.current = true;
      return;
    }
    refreshing.current = true;
    try {
      do {
        refreshAgain.current = false;
        applyView(await api<CustomerView>(`/api/public/shops/${shop.slug}`));
      } while (refreshAgain.current);
    } catch {
      /* keep the current view; SSE reconnect will retry */
    } finally {
      refreshing.current = false;
    }
  }, [applyView, shop.slug]);

  /** Tells the server the review prompt was shown, or that the customer went to write one. */
  const recordReview = useCallback(
    (event: "asked" | "clicked") => {
      void fetch(`/api/public/shops/${shop.slug}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event }),
        credentials: "same-origin",
        keepalive: true,
      }).catch(() => undefined);
    },
    [shop.slug],
  );

  // The browser bar and overscroll area match the card style.
  useEffect(() => {
    const color = SKINS[shop.skin].chrome;
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", color);
    document.documentElement.style.backgroundColor = color;
    return () => {
      if (before) meta?.setAttribute("content", before);
      document.documentElement.style.backgroundColor = "";
    };
  }, [shop.skin]);

  // ─── Live updates ──────────────────────────────────────────────────────
  const onEvent = useRef<(e: RealtimeEvent) => void>(() => undefined);
  onEvent.current = (event) => {
    if (event.type === "ready") {
      void refresh();
      return;
    }
    if ((event.type === "win.created" || event.type === "win.updated") && event.shopId === shop.id) {
      const before = view.wins.find((w) => w.id === event.win.id);
      upsertWin(event.win);
      if (event.type === "win.updated" && event.win.status === "REDEEMED" && before?.status !== "REDEEMED") {
        toast(t("card.redeemApproved", { reward: event.win.rewardTitle }), "success");
        if ("vibrate" in navigator) navigator.vibrate?.([40, 60, 120]);
        setBurst(true);
        setTimeout(() => setBurst(false), 3600);
      }
      return;
    }
    if (event.type === "visit.recorded" && event.shopId === shop.id) {
      // The counter recorded the bill: no stamp yet (no card ready), or the customer picks the card.
      setPinVersion((v) => v + 1);
      void refresh();
      if ("vibrate" in navigator) navigator.vibrate?.([30, 40, 60]);
      const given = event.visit.drawTickets;
      if (event.visit.kind === "CHOICE") {
        setTab("stamp");
        setChoiceOpen(true);
      } else if (given.length) {
        const n = given.reduce((sum, g) => sum + g.last - g.first + 1, 0);
        toast(given.length === 1 ? t("draw.c.got", { n, range: ticketRange(given[0].first, given[0].last) }) : t("draw.c.gotMany", { n }), "success");
      } else if (event.visit.scratchCards) {
        toast(t("scratch.gotOne"), "success");
      } else {
        toast(t("visit.billSaved"), "success");
      }
      return;
    }
    if (event.type === "visit.updated" && event.shopId === shop.id) {
      setPinVersion((v) => v + 1);
      setView((v) => (v.choice?.visitId === event.visitId ? { ...v, choice: null } : v));
      if (event.status === "REVERSED") toast(t("card.corrected"));
      setChoiceOpen(false);
      void refresh();
      return;
    }
    if (event.type !== "request.updated" || event.shopId !== shop.id) return;
    setPinVersion((v) => v + 1);

    // The counter undid a request (it's back in their queue) or the owner corrected the card.
    if (event.status === "PENDING" || event.status === "REVERSED") {
      toast(t("card.corrected"));
      void refresh();
      return;
    }

    setView((v) => {
      const pending = { ...v.pending };
      if (pending[event.offerId]?.id === event.requestId || event.status === "APPROVED") delete pending[event.offerId];
      const cards = event.card ? { ...v.cards, [event.offerId]: event.card } : v.cards;
      return { ...v, pending, cards };
    });
    // The visit count comes from the server: one bill can stamp several cards, and a stamp the
    // customer placed later belongs to a visit already counted.
    if (event.status === "APPROVED" && event.requestType === "STAMP") void refresh();

    if (event.status === "APPROVED" && event.requestType === "STAMP") {
      // The server says how long until the next stamp (a big bill can mean no wait at all).
      const waitSeconds = event.waitSeconds ?? shop.cooldownHours * 3600;
      if (waitSeconds > 0) {
        setCooldownUntil((c) => ({ ...c, [event.offerId]: Date.now() + waitSeconds * 1000 }));
      } else {
        setCooldownUntil((c) => {
          const next = { ...c };
          delete next[event.offerId];
          return next;
        });
      }
      if (event.card && event.card.currentStamps > 0) setPressed({ offerId: event.offerId, index: event.card.currentStamps });
      // Did this stamp win a reward? Then it's a big moment, not a toast.
      const unlocked = event.wins?.[0] ?? null;
      for (const w of event.wins ?? []) upsertWin(w);
      if ("vibrate" in navigator) navigator.vibrate?.(unlocked ? [40, 60, 40, 60, 160] : [30, 40, 60]);
      if (unlocked) {
        setTimeout(() => setCelebrate(unlocked), 650);
      } else if (event.drawTickets?.length) {
        const given = event.drawTickets;
        const n = given.reduce((sum, g) => sum + g.last - g.first + 1, 0);
        toast(given.length === 1 ? t("draw.c.got", { n, range: ticketRange(given[0].first, given[0].last) }) : t("draw.c.gotMany", { n }), "success");
      } else if (event.scratchCards) {
        toast(t("scratch.gotOne"), "success");
      } else {
        toast(t("card.approved"), "success");
      }
      if (event.scratchCards || event.drawTickets?.length) void refresh();
      if (!unlocked && view.askReview && shop.socialLinks.googleReview) {
        setView((v) => ({ ...v, askReview: false }));
        recordReview("asked");
        setTimeout(() => setReviewOpen(true), 1400);
      }
    } else if (event.status === "APPROVED") {
      toast(t("card.redeemApproved", { reward: event.rewardTitle ?? "" }), "success");
      if ("vibrate" in navigator) navigator.vibrate?.([40, 60, 120]);
      setBurst(true);
      setTimeout(() => setBurst(false), 3600);
    } else if (event.status === "DECLINED") {
      toast(t("card.declined"), "error");
    } else if (event.status === "EXPIRED") {
      toast(t("card.expired"));
    }
  };

  useEffect(() => {
    if (!verified) return;
    const es = new EventSource("/api/public/stream");
    es.onmessage = (msg) => {
      try {
        onEvent.current(JSON.parse(msg.data) as RealtimeEvent);
      } catch {
        /* ignore malformed frames */
      }
    };
    return () => es.close();
  }, [verified]);

  // Fallback: if a pending request passes its expiry without an event, re-sync.
  useEffect(() => {
    const overdue = Object.values(view.pending).some((p) => new Date(p.expiresAt).getTime() + 3000 < now);
    if (overdue) void refresh();
  }, [now, view.pending, refresh]);

  // ─── Actions ───────────────────────────────────────────────────────────
  async function forgetMe() {
    await api("/api/public/session", { method: "DELETE" }).catch(() => undefined);
    setView((v) => ({ ...v, customer: null, cards: {}, pending: {}, cooldowns: {} }));
  }

  // ─── Render ────────────────────────────────────────────────────────────
  return (
    <div {...skinProps(shop.skin, shop.themeAccent)} className="min-h-dvh">
      {view.devMock ? (
        <div className="border-b border-[#efdcb8] bg-warn-soft px-4 py-2 text-center text-xs text-[#7a4a0c]">{t("dev.mock")}</div>
      ) : null}

      <div className="mx-auto w-full max-w-md px-5 pb-10 pt-5">
        <header className="flex items-center gap-3.5">
          {shop.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shop.logoUrl} alt="" className="size-12 shrink-0 rounded-full border border-line bg-card object-cover" />
          ) : (
            <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-accent-ink">
              {shop.name.charAt(0)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className={cx("skin-title truncate text-[19px] font-semibold leading-tight", lang === "gu" && shop.nameGu && "font-gu")}>
              {shopName}
            </h1>
            {shop.tagline ? (
              <p className="mt-0.5 truncate text-sm text-stone">{shop.tagline}</p>
            ) : shop.category ? (
              <CategoryLine category={shop.category} />
            ) : null}
          </div>
          <LangToggle />
        </header>

        <main className="mt-5">
          <TabBar tabs={tabs} active={activeTab} onChange={setTab} badges={{ winners: readyWins, scratch: view.scratchCards.length }} />
          {activeTab === "menu" ? (
            <MenuView menu={view.menu} />
          ) : !verified ? (
            <>
              {activeTab === "luckyDraw" && view.luckyDraws.length ? (
                <div className="mb-4">
                  <LuckyDrawTab draws={view.luckyDraws} />
                </div>
              ) : view.offers[0] ? (
                <JoinPitch offer={view.offers[0]} />
              ) : null}
              <div className="ticket px-5 py-6">
                <VerifyForm slug={shop.slug} onVerified={applyView} />
              </div>
            </>
          ) : view.needsName ? (
            <>
              {view.offers[0] ? <JoinPitch offer={view.offers[0]} /> : null}
              <div className="ticket px-5 py-6">
                <NameForm slug={shop.slug} onSaved={applyView} />
              </div>
            </>
          ) : activeTab === "winners" ? (
            <WinnersTab wins={view.wins} winners={view.winners} />
          ) : activeTab === "luckyDraw" ? (
            <LuckyDrawTab draws={view.luckyDraws} />
          ) : activeTab === "scratch" ? (
            <ScratchTab
              slug={shop.slug}
              cards={view.scratchCards}
              rules={view.scratchRules}
              onScratched={onScratched}
              onShowWinners={() => setTab("winners")}
            />
          ) : (
            <>
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <p className={cx("text-[15px] text-stone", gu)}>
                  <span className="font-medium text-ink">{t("card.hello", { name: view.customer!.name })}</span>
                  {view.customer!.totalVisits > 0 ? (
                    <span className="num ml-2 text-sm">{t("card.visits", { n: view.customer!.totalVisits })}</span>
                  ) : null}
                </p>
                <button type="button" onClick={() => void forgetMe()} className={cx("h-11 text-sm text-stone underline-offset-4 hover:underline", gu)}>
                  {t("card.notYou")}
                </button>
              </div>

              <HomeScreenTip slug={shop.slug} show={view.customer!.totalVisits >= 1} />
              {tabs.includes("luckyDraw") ? <LuckyDrawTeaser draws={view.luckyDraws} onOpen={() => setTab("luckyDraw")} /> : null}

              {view.offers.length === 0 ? (
                <Notice className={gu}>{t("card.noOffers")}</Notice>
              ) : (
                <div className="flex flex-col gap-6">
                  {view.choice ? (
                    <StampChoice
                      slug={shop.slug}
                      choice={view.choice}
                      offers={view.offers}
                      cards={view.cards}
                      open={choiceOpen}
                      onOpenChange={setChoiceOpen}
                      onChosen={() => {
                        setView((v) => ({ ...v, choice: null }));
                        void refresh();
                      }}
                    />
                  ) : null}
                  <CounterPin slug={shop.slug} version={pinVersion} />
                  {view.offers.map((offer) => {
                    const card = view.cards[offer.id] ?? null;
                    const pending = view.pending[offer.id];
                    const stamps = card?.currentStamps ?? 0;
                    const readyReward = offer.rewards.some(
                      (r) => stamps >= r.stampsRequired && !card?.redeemedRewardIds.includes(r.id),
                    );
                    const blockedFull = stamps >= offer.totalStamps && readyReward;
                    // Rounded, not ceiled: "now" and the end time are read a moment apart, and ceiling
                    // that gap made the server and the browser disagree by a second.
                    const cooldownLeft = Math.max(0, Math.round(((cooldownUntil[offer.id] ?? 0) - now) / 1000));
                    const pendingLeft = pending ? Math.max(0, Math.ceil((new Date(pending.expiresAt).getTime() - now) / 1000)) : 0;
                    const waitTotal = offerRule(offer, shop.cooldownHours).waitHours * 3600;
                    const waited = waitTotal > 0 ? Math.min(100, Math.max(0, Math.round(((waitTotal - cooldownLeft) / waitTotal) * 100))) : 100;

                    return (
                      <StampCard
                        key={offer.id}
                        offer={offer}
                        card={card}
                        pressedIndex={pressed?.offerId === offer.id ? pressed.index : null}
                        socialProof={view.socialProof}
                        renderRewardAction={(reward, state) => {
                          if (state === "ready" && pending?.type === "REDEEM" && pending.rewardId === reward.id) {
                            return <span className="ink-pulse mr-3" aria-label={t("card.redeemWaiting")} />;
                          }
                          // Won this round: the code is in Winners.
                          if (state === "redeemed" && view.wins.some((w) => w.status === "PENDING" && w.rewardTitle === reward.rewardTitle)) {
                            return (
                              <Button size="sm" variant="secondary" onClick={() => setTab("winners")} className="h-11 px-4">
                                <span className={gu}>{t("scratch.showCode")}</span>
                              </Button>
                            );
                          }
                          return null;
                        }}
                      >
                        {pending?.type === "STAMP" ? (
                          <div className="rounded-xl border border-line bg-paper px-4 py-4" role="status">
                            <div className="flex items-center gap-3">
                              <span className="ink-pulse" aria-hidden />
                              <p className={cx("text-[15px] font-medium", gu)}>{t("card.waiting")}</p>
                            </div>
                            <p className={cx("mt-1.5 pl-[22px] text-sm text-stone", gu)}>
                              {t("card.waitingHint", { time: mounted ? formatDuration(pendingLeft) : "…" })}
                            </p>
                          </div>
                        ) : pending?.type === "REDEEM" ? (
                          <div className="flex items-center gap-3 rounded-xl border border-line bg-paper px-4 py-4" role="status">
                            <span className="ink-pulse" aria-hidden />
                            <p className={cx("text-[15px] font-medium", gu)}>{t("card.redeemWaiting")}</p>
                          </div>
                        ) : blockedFull ? (
                          <Notice className={gu}>{t("card.full")}</Notice>
                        ) : cooldownLeft > 0 ? (
                          <div className="rounded-xl border border-line bg-paper px-4 py-3" role="timer" data-card-wait={offer.id}>
                            <div className="flex items-center justify-between gap-3">
                              <span className={cx("flex items-center gap-2 text-[15px] font-medium", gu)}>
                                <Hourglass className="pin-sand size-4 text-accent" aria-hidden />
                                {t("card.nextStamp")}
                              </span>
                              <span className="num text-[15px] font-semibold">{mounted ? formatDuration(cooldownLeft) : "…"}</span>
                            </div>
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.07]" aria-hidden>
                              <div className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear" style={{ width: `${waited}%` }} />
                            </div>
                          </div>
                        ) : (
                          <p
                            className={cx(
                              "flex items-center justify-center gap-2 rounded-xl bg-approve-soft px-4 py-3 text-[15px] font-semibold text-approve",
                              gu,
                            )}
                            data-card-ready={offer.id}
                          >
                            <Check className="size-4" strokeWidth={3} aria-hidden />
                            {t("card.readyNow")}
                          </p>
                        )}
                        <ul className={cx("mt-3 space-y-0.5 text-center text-sm text-stone", gu)}>
                          {describeRule(t, offerRule(offer, shop.cooldownHours)).map((line) => (
                            <li key={line} className="num">
                              {line}
                            </li>
                          ))}
                        </ul>
                      </StampCard>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </main>

        <ShopFooter shop={shop} onReviewClick={verified ? () => recordReview("clicked") : undefined} />
      </div>

      <WinCelebration
        win={celebrate}
        onClose={() => setCelebrate(null)}
        onShowCode={() => {
          setCelebrate(null);
          setTab("winners");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
      <ConfettiBurst show={burst} />

      <Sheet open={reviewOpen} onClose={() => setReviewOpen(false)} title={t("review.title")} closeLabel={t("common.close")}>
        <p className={cx("text-[15px] leading-relaxed text-stone", gu)}>{t("review.body", { shop: shopName })}</p>
        <div className="mt-6 flex flex-col gap-2">
          <a
            href={shop.socialLinks.googleReview}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              recordReview("clicked");
              setReviewOpen(false);
            }}
            className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-accent px-6 text-base font-medium text-accent-ink"
          >
            <Star className="size-5" aria-hidden />
            <span className={gu}>{t("review.cta")}</span>
          </a>
          <Button variant="ghost" size="lg" block onClick={() => setReviewOpen(false)}>
            <span className={gu}>{t("review.later")}</span>
          </Button>
        </div>
      </Sheet>
    </div>
  );
}


function CategoryLine({ category }: { category: NonNullable<CustomerView["shop"]["category"]> }) {
  const { lang } = useI18n();
  const Icon = categoryIcon(category.icon);
  const label = lang === "gu" && category.nameGu ? category.nameGu : category.name;
  return (
    <p className={cx("mt-0.5 flex items-center gap-1 truncate text-sm text-stone", lang === "gu" && category.nameGu && "font-gu")}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {label}
    </p>
  );
}
