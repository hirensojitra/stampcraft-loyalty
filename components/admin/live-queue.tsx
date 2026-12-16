"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatRupees } from "@/lib/stamp-rules";
import { BadgeCheck, Gift, Stamp, Volume2, VolumeX } from "lucide-react";
import { ApiError, api, formatDuration } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import type { QueueItem, RealtimeEvent } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Notice, cx, useNow, useToast } from "../ui";
import { playChime, unlockAudio } from "./chime";
import { PushToggle } from "./push-toggle";
import { RecentActivity } from "./recent-activity";
import { announceCounterChange } from "./counter-overview";

type Conn = "connecting" | "live" | "reconnecting";
const SOUND_KEY = "sc_queue_sound";

export function LiveQueue({ vapidPublicKey }: { vapidPublicKey: string | null }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const now = useNow(1000);
  const gu = lang === "gu" ? "font-gu" : "";

  const [items, setItems] = useState<QueueItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [conn, setConn] = useState<Conn>("connecting");
  const [sound, setSound] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, { bill: string; note: string }>>({});
  const [working, setWorking] = useState<Record<string, "approve" | "decline">>({});
  /** Bumped whenever something is handled, so the activity list reloads. */
  const [activityVersion, setActivityVersion] = useState(0);
  const bumpActivity = useCallback(() => {
    setActivityVersion((v) => v + 1);
    announceCounterChange();
  }, []);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    try {
      setSound(localStorage.getItem(SOUND_KEY) !== "off");
    } catch {
      /* storage unavailable */
    }
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await api<{ requests: QueueItem[] }>("/api/merchant/requests");
      setItems(res.requests);
    } catch {
      /* the SSE reconnect will retry */
    } finally {
      setLoaded(true);
    }
  }, []);

  const onEvent = useRef<(e: RealtimeEvent) => void>(() => undefined);
  onEvent.current = (event) => {
    if (event.type === "ready") {
      setConn("live");
      void load();
      return;
    }
    if (event.type === "request.created") {
      setItems((list) => (list.some((i) => i.id === event.request.id) ? list : [...list, event.request]));
      if (event.requeued) {
        // An undo put it back: no chime, but the activity list changed.
        bumpActivity();
        return;
      }
      announceCounterChange();
      if (soundRef.current) playChime();
      if (document.hidden) document.title = `• ${t("queue.newRequest", { name: event.request.customer.name })}`;
      return;
    }
    if (event.type === "request.updated" && event.status !== "PENDING") {
      setItems((list) => list.filter((i) => i.id !== event.requestId));
      bumpActivity();
    }
  };

  useEffect(() => {
    const es = new EventSource("/api/merchant/stream");
    es.onmessage = (msg) => {
      try {
        onEvent.current(JSON.parse(msg.data) as RealtimeEvent);
      } catch {
        /* ignore malformed frames */
      }
    };
    es.onerror = () => setConn("reconnecting");
    const restoreTitle = () => {
      if (!document.hidden) document.title = "Counter | StampCraft";
    };
    document.addEventListener("visibilitychange", restoreTitle);
    return () => {
      es.close();
      document.removeEventListener("visibilitychange", restoreTitle);
    };
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function toggleSound() {
    const next = !sound;
    setSound(next);
    unlockAudio();
    try {
      localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      /* ignore */
    }
  }

  async function act(item: QueueItem, action: "approve" | "decline") {
    const draft = drafts[item.id] ?? { bill: "", note: "" };
    const bill = draft.bill.trim() ? Math.round(Number(draft.bill)) : null;
    setWorking((w) => ({ ...w, [item.id]: action }));
    try {
      await api(`/api/merchant/requests/${item.id}`, {
        body: { action, billAmount: Number.isFinite(bill) ? bill : null, note: draft.note.trim() || null },
      });
      setItems((list) => list.filter((i) => i.id !== item.id));
      bumpActivity();
      const undoAction = { action: { label: t("queue.undo"), onClick: () => void undo(item) }, duration: 10_000 };
      if (action === "decline") toast(t("queue.declinedToast"), "neutral", undoAction);
      else
        toast(
          t(item.type === "STAMP" ? "queue.approvedToast" : "queue.redeemedToast", { name: item.customer.name }),
          "success",
          undoAction,
        );
    } catch (err) {
      toast(err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic"), "error");
      void load();
    } finally {
      setWorking((w) => {
        const next = { ...w };
        delete next[item.id];
        return next;
      });
    }
  }

  /** Undo right after a wrong tap: the request goes back to the queue (or is reversed if it timed out). */
  async function undo(item: QueueItem) {
    try {
      const res = await api<{ status: "PENDING" | "REVERSED" }>(`/api/merchant/requests/${item.id}/undo`, { body: {} });
      if (res.status === "PENDING") {
        setItems((list) => (list.some((i) => i.id === item.id) ? list : [...list, item]));
        toast(t("queue.undone"), "success");
      } else {
        toast(t("queue.undoneReversed"), "success");
      }
    } catch (err) {
      toast(err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic"), "error");
    } finally {
      bumpActivity();
    }
  }

  const visible = items
    .filter((i) => new Date(i.expiresAt).getTime() > now)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return (
    <section aria-labelledby="queue-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 id="queue-title" className={cx("text-xl font-semibold tracking-tight", gu)}>
            {t("queue.title")}
          </h2>
          <span
            className={cx(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
              conn === "live" ? "bg-approve-soft text-approve" : "bg-warn-soft text-[#7a4a0c]",
            )}
            role="status"
          >
            <span className={cx("size-1.5 rounded-full", conn === "live" ? "bg-approve" : "bg-[#b7791f]")} />
            <span className={gu}>{conn === "live" ? t("queue.live") : t("queue.reconnecting")}</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={sound}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-medium hover:border-line-strong"
          >
            {sound ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
            <span className={gu}>{sound ? t("queue.soundOn") : t("queue.soundOff")}</span>
          </button>
          <PushToggle publicKey={vapidPublicKey} />
        </div>
      </div>

      <div className="mt-6">
        {!loaded ? (
          <p className={cx("text-stone", gu)}>{t("common.loading")}</p>
        ) : visible.length === 0 ? (
          <div className="relative overflow-hidden rounded-[20px] border border-dashed border-line-strong bg-card/60 px-6 py-12 text-center">
            <div className="pointer-events-none absolute left-1/2 top-6 size-40 -translate-x-1/2 rounded-full bg-accent/10 blur-2xl" aria-hidden />
            <span className="relative mx-auto inline-flex size-16 items-center justify-center rounded-full border-2 border-dashed border-accent/40 text-accent">
              <Stamp className="size-7" strokeWidth={1.75} aria-hidden />
            </span>
            <p className={cx("relative mt-4 text-[17px] font-semibold", gu)}>{t("home.allClear")}</p>
            <p className={cx("relative mx-auto mt-1.5 max-w-sm text-[15px] leading-relaxed text-stone", gu)}>{t("queue.empty")}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-4">
            {visible.map((item) => {
              const draft = drafts[item.id] ?? { bill: "", note: "" };
              const left = Math.ceil((new Date(item.expiresAt).getTime() - now) / 1000);
              const isRedeem = item.type === "REDEEM";
              const setDraft = (patch: Partial<typeof draft>) =>
                setDrafts((d) => ({ ...d, [item.id]: { ...draft, ...patch } }));
              return (
                <li key={item.id} className="ticket queue-enter overflow-hidden">
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cx(
                            "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold",
                            isRedeem ? "bg-accent text-accent-ink" : "border border-line-strong text-ink",
                          )}
                        >
                          {isRedeem ? <Gift className="size-3.5" aria-hidden /> : <Stamp className="size-3.5" aria-hidden />}
                          <span className={gu}>{isRedeem ? t("queue.redeemReq") : t("queue.stampReq")}</span>
                        </span>
                        <span className={cx("num text-xs", left < 120 ? "text-decline" : "text-stone", gu)}>
                          {t("queue.expiresIn", { time: formatDuration(left) })}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center gap-3">
                        <span
                          className={cx(
                            "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-lg font-semibold",
                            isRedeem ? "bg-accent text-accent-ink" : "bg-accent/12 text-accent",
                          )}
                          aria-hidden
                        >
                          {item.customer.name.charAt(0).toUpperCase()}
                        </span>
                        <p className="min-w-0 text-[22px] font-semibold leading-tight">{item.customer.name}</p>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-stone">
                        <span className="num text-ink">{formatPhone(item.customer.phone)}</span>
                        {item.customer.verified ? (
                          <span className="inline-flex items-center gap-1 text-approve">
                            <BadgeCheck className="size-4" aria-hidden />
                            <span className={cx("text-sm", gu)}>{t("queue.verified")}</span>
                          </span>
                        ) : (
                          <span className={cx("text-sm", gu)}>{t("queue.unverified")}</span>
                        )}
                        <span className={cx("num text-sm", gu)}>{t("queue.visits", { n: item.customer.totalVisits })}</span>
                      </p>
                      <p className={cx("num mt-2 text-sm text-stone", gu)}>
                        {t("queue.progress", { n: item.currentStamps, total: item.offer.totalStamps, offer: item.offer.title })}
                      </p>
                      <div className="mt-2 flex max-w-xs gap-1" aria-hidden>
                        {Array.from({ length: item.offer.totalStamps }, (_, i) => (
                          <span key={i} className={cx("h-1.5 flex-1 rounded-full", i < item.currentStamps ? "bg-accent" : "bg-line")} />
                        ))}
                      </div>
                      {isRedeem && item.reward ? (
                        <p className="mt-3 rounded-lg border border-accent/30 bg-accent/[0.06] px-3 py-2 text-[15px] font-medium text-ink">
                          {item.reward.rewardTitle}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="ticket-perforation" aria-hidden />

                  <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
                    <label className="flex flex-col gap-1 sm:w-36">
                      <span className={cx("text-xs font-medium text-stone", gu)}>
                        {t("queue.bill")} <span className="font-normal text-muted">({t("common.optional")})</span>
                      </span>
                      <input
                        value={draft.bill}
                        onChange={(e) => setDraft({ bill: e.target.value.replace(/[^\d]/g, "").slice(0, 7) })}
                        inputMode="numeric"
                        placeholder="0"
                        className="num h-11 rounded-xl border border-line bg-card px-3 text-[15px] focus:border-ink focus:outline-none"
                      />
                      {!isRedeem && item.offer.instantAmount != null ? (
                        <span
                          className={cx(
                            "num text-xs",
                            Number(draft.bill) > item.offer.instantAmount ? "font-medium text-approve" : "text-stone",
                            gu,
                          )}
                        >
                          {Number(draft.bill) > item.offer.instantAmount
                            ? t("queue.instantOn")
                            : t("queue.instantHint", { amount: formatRupees(item.offer.instantAmount) })}
                        </span>
                      ) : null}
                    </label>
                    <label className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className={cx("text-xs font-medium text-stone", gu)}>
                        {t("queue.note")} <span className="font-normal text-muted">({t("common.optional")})</span>
                      </span>
                      <input
                        value={draft.note}
                        onChange={(e) => setDraft({ note: e.target.value.slice(0, 200) })}
                        className="h-11 rounded-xl border border-line bg-card px-3 text-[15px] focus:border-ink focus:outline-none"
                      />
                    </label>
                    <div className="flex gap-2 sm:ml-2">
                      <Button
                        variant="decline"
                        size="lg"
                        className="flex-1 sm:flex-none"
                        loading={working[item.id] === "decline"}
                        disabled={Boolean(working[item.id])}
                        onClick={() => void act(item, "decline")}
                      >
                        <span className={gu}>{t("queue.decline")}</span>
                      </Button>
                      <Button
                        variant="approve"
                        size="lg"
                        className="flex-[2] sm:min-w-40 sm:flex-none"
                        loading={working[item.id] === "approve"}
                        disabled={Boolean(working[item.id])}
                        onClick={() => void act(item, "approve")}
                      >
                        <span className={gu}>{t("queue.accept")}</span>
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {conn === "reconnecting" && loaded ? (
        <Notice tone="warn" className={cx("mt-4", gu)}>
          {t("queue.reconnecting")}
        </Notice>
      ) : null}

      <RecentActivity version={activityVersion} onChanged={bumpActivity} />
    </section>
  );
}
