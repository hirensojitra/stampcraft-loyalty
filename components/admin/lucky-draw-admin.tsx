"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  CalendarRange,
  Camera,
  Check,
  Circle,
  Clapperboard,
  FlaskConical,
  Pencil,
  Play,
  Plus,
  Square,
  Ticket,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatINR } from "@/lib/billing-shared";
import { formatPhone } from "@/lib/phone";
import { MAX_PRIZES, MAX_WINNERS, cashTotal, prizeText, winnerCount } from "@/lib/lucky-draw-input";
import type { LuckyDrawAdminItem, PracticeCheck, PracticeDraw } from "@/lib/lucky-draw";
import { useI18n } from "../i18n-provider";
import { Button, Field, Input, Notice, Sheet, Switch, cx, useToast } from "../ui";
import { useCroppedUpload } from "./image-crop";
import { DrawShow, type DrawShowShop } from "./draw-show";

type List = { draws: LuckyDrawAdminItem[] };
type PrizeDraft = { kind: "CASH" | "ITEM"; amount: string; title: string; titleGu: string; imageUrl: string | null; quantity: string };
type Draft = {
  id: string | null;
  title: string;
  titleGu: string;
  startDate: string;
  endDate: string;
  minBill: string;
  perAmount: string;
  maxTicketsPerBill: string;
  targetAmount: string;
  prizes: PrizeDraft[];
  oneWinPerCustomer: boolean;
  drawNeedsTarget: boolean;
};

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
/** "8 Jan" from a full date and time. */
const showDate = (iso: string, lang: string) =>
  new Intl.DateTimeFormat(lang === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso));
const showDay = (d: string, lang: string) =>
  new Intl.DateTimeFormat(lang === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const wholeNumber = (v: string) => (v.trim() ? Math.round(Number(v)) : null);
const emptyPrize = (amount = ""): PrizeDraft => ({ kind: "CASH", amount, title: "", titleGu: "", imageUrl: null, quantity: "1" });
/** The prize rows as numbers, the way the server reads them. */
const prizeBody = (prizes: PrizeDraft[]) =>
  prizes.map((p) => ({
    kind: p.kind,
    amount: p.kind === "CASH" ? wholeNumber(p.amount) : null,
    title: p.title.trim() || null,
    titleGu: p.titleGu.trim() || null,
    imageUrl: p.imageUrl,
    quantity: Math.max(1, wholeNumber(p.quantity) ?? 1),
  }));

const STATUS_TONE: Record<LuckyDrawAdminItem["status"], string> = {
  upcoming: "bg-[#eef3fb] text-[#29507f] border-[#d6e2f2]",
  running: "bg-approve-soft text-approve border-[#cfe2d7]",
  ended: "bg-warn-soft text-[#7a4a0c] border-[#efdcb8]",
  drawn: "bg-paper text-stone border-line",
};

export interface LuckyDrawSettings {
  allowed: boolean;
  enabled: boolean;
  stampEnabled: boolean;
  billRequired: boolean;
}

export function LuckyDrawAdmin({ initial, settings, shop }: { initial: LuckyDrawAdminItem[]; settings: LuckyDrawSettings; shop: DrawShowShop }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [list, setList] = useState(initial);
  const [archiveTab, setArchiveTab] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The draw whose show is open, and whether it was just drawn (a live show) or is a replay. */
  const [show, setShow] = useState<{ id: string; live: boolean } | null>(null);
  /** A practice draw: its ready check, then its show. Nothing of it is saved. */
  const [practice, setPractice] = useState<PracticeDraw | null>(null);
  const [practiceShow, setPracticeShow] = useState(false);
  const [practicing, setPracticing] = useState<string | null>(null);
  const crop = useCroppedUpload("reward");
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRow = useRef(0);
  const [uploading, setUploading] = useState<number | null>(null);
  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));
  const name = (c: { title: string; titleGu: string | null }) => (lang === "gu" && c.titleGu ? c.titleGu : c.title);

  async function call(fn: () => Promise<List>, done?: string) {
    setBusy(true);
    setError(null);
    try {
      setList((await fn()).draws);
      if (done) toast(done, "success");
      return true;
    } catch (err) {
      setError(describe(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startNew() {
    const start = today();
    setError(null);
    setDraft({
      id: null,
      title: "",
      titleGu: "",
      startDate: start,
      endDate: addDays(start, 6),
      minBill: "500",
      perAmount: "",
      maxTicketsPerBill: "5",
      targetAmount: "",
      prizes: [emptyPrize("500"), emptyPrize("400"), emptyPrize("300")],
      oneWinPerCustomer: true,
      drawNeedsTarget: false,
    });
  }

  function edit(c: LuckyDrawAdminItem) {
    setError(null);
    setDraft({
      id: c.id,
      title: c.title,
      titleGu: c.titleGu ?? "",
      startDate: c.startDate,
      endDate: c.endDate,
      minBill: String(c.minBill),
      perAmount: c.perAmount ? String(c.perAmount) : "",
      maxTicketsPerBill: String(c.maxTicketsPerBill),
      targetAmount: c.targetAmount ? String(c.targetAmount) : "",
      prizes: c.prizes.map((p) => ({
        kind: p.kind,
        amount: p.amount ? String(p.amount) : "",
        title: p.title ?? "",
        titleGu: p.titleGu ?? "",
        imageUrl: p.imageUrl,
        quantity: String(p.quantity),
      })),
      oneWinPerCustomer: c.oneWinPerCustomer,
      drawNeedsTarget: c.drawNeedsTarget,
    });
  }

  async function save() {
    if (!draft) return;
    const target = wholeNumber(draft.targetAmount);
    const body = {
      title: draft.title,
      titleGu: draft.titleGu || null,
      startDate: draft.startDate,
      endDate: draft.endDate,
      minBill: wholeNumber(draft.minBill) ?? 0,
      perAmount: wholeNumber(draft.perAmount),
      maxTicketsPerBill: wholeNumber(draft.maxTicketsPerBill) ?? 1,
      targetAmount: target,
      prizes: prizeBody(draft.prizes),
      oneWinPerCustomer: draft.oneWinPerCustomer,
      drawNeedsTarget: Boolean(target) && draft.drawNeedsTarget,
    };
    const ok = await call(
      () => api<List>(draft.id ? `/api/merchant/lucky-draws/${draft.id}` : "/api/merchant/lucky-draws", { method: draft.id ? "PATCH" : "POST", body }),
      t("common.saved"),
    );
    if (ok) setDraft(null);
  }

  async function startDraw(c: LuckyDrawAdminItem) {
    if (!window.confirm(t("draw.drawConfirm", { n: c.tickets, w: winnerCount(c.prizes) }))) return;
    const ok = await call(() => api<List>(`/api/merchant/lucky-draws/${c.id}/draw`, { method: "POST" }));
    if (ok) setShow({ id: c.id, live: true });
  }

  async function startPractice(c: LuckyDrawAdminItem) {
    setPracticing(c.id);
    try {
      setPractice(await api<PracticeDraw>(`/api/merchant/lucky-draws/${c.id}/practice`, { method: "POST" }));
    } catch (err) {
      toast(err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic"), "error");
    } finally {
      setPracticing(null);
    }
  }

  /** One line of the ready check, in the owner's words. */
  function checkText(c: PracticeCheck) {
    const p = c.params;
    switch (c.key) {
      case "ended":
        return c.state === "ok" ? t("draw.practice.endedOk") : t("draw.practice.endsOn", { date: showDay(String(p.date), lang) });
      case "tickets":
        return c.state === "ok" ? t("draw.practice.ticketsOk", { tickets: p.tickets, customers: p.customers }) : t("draw.practice.ticketsNone");
      case "prizes":
        return c.state === "ok" ? t("draw.practice.prizesOk", { prizes: p.prizes, winners: p.winners }) : t("draw.practice.prizesNone");
      case "target":
        return t(c.state === "ok" ? "draw.practice.targetOk" : "draw.practice.targetShort", {
          turnover: formatINR(Number(p.turnover)),
          target: formatINR(Number(p.target)),
        });
      case "people":
        return t("draw.practice.people", { customers: p.customers, winners: p.winners });
      case "billRequired":
        return c.state === "ok" ? t("draw.practice.billOk") : t("draw.practice.billOff");
    }
  }

  function setPrize(i: number, patch: Partial<PrizeDraft>) {
    if (!draft) return;
    setDraft({ ...draft, prizes: draft.prizes.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  }
  function movePrize(i: number, by: -1 | 1) {
    if (!draft) return;
    const next = [...draft.prizes];
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    setDraft({ ...draft, prizes: next });
  }
  async function onPhoto(file: File | undefined) {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const row = photoRow.current;
    setUploading(row);
    try {
      const url = await crop.start(file);
      if (url) setPrize(row, { imageUrl: url });
    } catch (err) {
      setError(describe(err));
    } finally {
      setUploading(null);
    }
  }

  const ruleText = (c: { minBill: number; perAmount: number | null; maxTicketsPerBill: number }) =>
    c.perAmount
      ? t("draw.rulePer", { min: formatINR(c.minBill), per: formatINR(c.perAmount), max: c.maxTicketsPerBill })
      : t("draw.ruleOne", { min: formatINR(c.minBill) });

  const draftPrizes = draft ? prizeBody(draft.prizes) : [];
  const draftCash = cashTotal(draftPrizes);
  const draftWinners = winnerCount(draftPrizes);
  const draftTarget = draft ? wholeNumber(draft.targetAmount) : null;
  const showing = show ? list.find((d) => d.id === show.id) : null;

  return (
    <div>
      {crop.element}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className={cx("text-2xl font-semibold tracking-tight", gu)}>{t("draw.title")}</h1>
          <p className={cx("mt-1 max-w-2xl text-sm text-stone", gu)}>{t("draw.subtitle")}</p>
        </div>
        <Button onClick={startNew} disabled={busy || !settings.allowed}>
          <Plus className="size-4" aria-hidden />
          <span className={gu}>{t("draw.new")}</span>
        </Button>
      </div>

      {!settings.allowed ? (
        <Notice tone="warn" className={cx("mt-5", gu)}>
          {t("modules.notInPlan")}
        </Notice>
      ) : !settings.enabled || !settings.stampEnabled ? (
        <Notice tone="warn" className={cx("mt-5", gu)}>
          {!settings.stampEnabled ? t("modules.luckyDrawNeedsStamp") : t("draw.off")}{" "}
          <Link href="/admin/profile" className="font-semibold underline underline-offset-4">
            {t("menuAdmin.turnOn")}
          </Link>
        </Notice>
      ) : null}
      {settings.allowed && !settings.billRequired ? (
        <Notice tone="warn" className={cx("mt-4", gu)}>
          {t("draw.needsBill")}{" "}
          <Link href="/admin/profile" className="font-semibold underline underline-offset-4">
            {t("draw.openSettings")}
          </Link>
        </Notice>
      ) : null}
      {error && !draft ? (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      ) : null}

      {list.some((c) => c.archived) || archiveTab ? (
        <div role="tablist" className="mt-5 inline-flex rounded-xl border border-line bg-paper p-1">
          {([false, true] as const).map((tab) => (
            <button
              key={String(tab)}
              type="button"
              role="tab"
              aria-selected={archiveTab === tab}
              onClick={() => setArchiveTab(tab)}
              className={cx(
                "num h-10 rounded-lg px-4 text-sm font-medium transition-colors",
                archiveTab === tab ? "bg-card text-ink shadow-sm" : "text-stone hover:text-ink",
                gu,
              )}
            >
              {tab ? t("draw.archiveTab", { n: list.filter((c) => c.archived).length }) : t("draw.currentTab")}
            </button>
          ))}
        </div>
      ) : null}

      {archiveTab ? <p className={cx("mt-4 text-sm text-stone", gu)}>{t("draw.archiveHint")}</p> : null}
      {!list.filter((c) => c.archived === archiveTab).length ? (
        <p className={cx("mt-4 rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-stone", gu)}>
          {t(archiveTab ? "draw.archiveNone" : "draw.none")}
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {list.filter((c) => c.archived === archiveTab).map((c) => {
            const pct = c.targetAmount ? Math.min(100, Math.round((c.turnover / c.targetAmount) * 100)) : null;
            const targetMissed = c.drawNeedsTarget && c.targetAmount != null && c.turnover < c.targetAmount;
            const cash = cashTotal(c.prizes);
            return (
              <li key={c.id} className="rounded-xl border border-line bg-card px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={cx("text-[16px] font-semibold", gu)}>{name(c)}</p>
                    <p className={cx("mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone", gu)}>
                      <span className="inline-flex items-center gap-1">
                        <CalendarRange className="size-4" aria-hidden />
                        {showDay(c.startDate, lang)} – {showDay(c.endDate, lang)}
                      </span>
                      <span>{ruleText(c)}</span>
                    </p>
                  </div>
                  <span className={cx("rounded-full border px-2.5 py-0.5 text-xs font-semibold", STATUS_TONE[c.status], gu)}>{t(`draw.status.${c.status}`)}</span>
                </div>

                <div className="mt-3">
                  <p className={cx("text-sm text-stone", gu)}>
                    {t("draw.prizeSummary", { w: winnerCount(c.prizes) })}
                    {cash ? ` · ${t("draw.cashTotal", { total: formatINR(cash) })}` : ""}
                  </p>
                  <ol className="mt-1.5 flex flex-wrap gap-1.5">
                    {c.prizes.map((p) => (
                      <li key={p.id} className={cx("inline-flex items-center gap-1.5 rounded-lg bg-paper px-2.5 py-1 text-sm", gu)}>
                        <span className="num text-xs font-semibold text-accent">#{p.rank}</span>
                        <span className="font-medium">{prizeText(p, lang)}</span>
                        {p.quantity > 1 ? <span className="num text-xs text-stone">× {p.quantity}</span> : null}
                      </li>
                    ))}
                  </ol>
                </div>

                {pct != null ? (
                  <div className="mt-3">
                    <div className="flex justify-between text-sm">
                      <span className={gu}>{t("draw.turnover")}</span>
                      <span className="num font-semibold">
                        {formatINR(c.turnover)} / {formatINR(c.targetAmount!)} · {pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-paper" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                      <div className={cx("h-full rounded-full", pct >= 100 ? "bg-approve" : "bg-accent")} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                ) : null}

                <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ["draw.turnover", formatINR(c.turnover)],
                      ["draw.bills", String(c.bills)],
                      ["draw.tickets", String(c.tickets)],
                      ["draw.customers", String(c.customers)],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-paper px-3 py-2">
                      <dt className={cx("text-xs text-stone", gu)}>{t(k)}</dt>
                      <dd className="num text-lg font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>

                {c.winners.length ? (
                  <div className="mt-3 rounded-lg border border-accent/30 bg-accent/[0.06] px-3 py-3">
                    <p className={cx("flex items-center gap-2 text-sm font-semibold", gu)}>
                      <Trophy className="size-4 text-accent" aria-hidden />
                      {t("draw.winners")}
                    </p>
                    <ol className="mt-2 flex flex-col gap-1.5">
                      {[...c.winners]
                        .sort((a, b) => b.revealOrder - a.revealOrder)
                        .map((w) => {
                          const p = c.prizes.find((x) => x.id === w.prizeId);
                          return (
                            <li key={w.ticketNo} className={cx("text-sm", gu)}>
                              <span className="num font-semibold text-accent">#{p?.rank} </span>
                              <span className="font-semibold">{p ? prizeText(p, lang) : ""}</span>
                              {": "}
                              {t("draw.winnerLine", { name: w.name, n: w.ticketNo })}
                              <span className="num text-stone">
                                {" · "}
                                {formatPhone(w.phone)}
                                {w.claimCode ? ` · ${t("draw.claimCode")} ${w.claimCode}` : ""}
                                {w.claimed ? ` · ${t("draw.handedOver")}` : ""}
                              </span>
                            </li>
                          );
                        })}
                    </ol>
                    {c.winners.length < winnerCount(c.prizes) ? <p className={cx("mt-2 text-xs text-stone", gu)}>{t("draw.someUnwon")}</p> : null}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  {c.status === "ended" ? (
                    <Button disabled={busy || targetMissed || !c.tickets} onClick={() => void startDraw(c)}>
                      <Ticket className="size-4" aria-hidden />
                      <span className={gu}>{t("draw.draw")}</span>
                    </Button>
                  ) : null}
                  {c.status === "drawn" && c.winners.length ? (
                    <Button onClick={() => setShow({ id: c.id, live: false })}>
                      <Clapperboard className="size-4" aria-hidden />
                      <span className={gu}>{t("draw.showReel")}</span>
                    </Button>
                  ) : null}
                  {c.status !== "drawn" && !c.archived ? (
                    <Button variant="secondary" disabled={busy || practicing !== null} loading={practicing === c.id} onClick={() => void startPractice(c)}>
                      <FlaskConical className="size-4" aria-hidden />
                      <span className={gu}>{t("draw.practice.button")}</span>
                    </Button>
                  ) : null}
                  {c.status !== "drawn" ? (
                    <Button variant="secondary" disabled={busy} onClick={() => edit(c)}>
                      <Pencil className="size-4" aria-hidden />
                      <span className={gu}>{t("common.edit")}</span>
                    </Button>
                  ) : null}
                  {c.status === "running" || c.status === "upcoming" ? (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(t("draw.stopConfirm")))
                          void call(() => api<List>(`/api/merchant/lucky-draws/${c.id}`, { method: "PATCH", body: { action: "stop" } }));
                      }}
                    >
                      <Square className="size-4" aria-hidden />
                      <span className={gu}>{t("draw.stop")}</span>
                    </Button>
                  ) : null}
                  {!c.archived && (c.status === "ended" || c.status === "drawn") ? (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void call(() => api<List>(`/api/merchant/lucky-draws/${c.id}`, { method: "PATCH", body: { action: "archive" } }))}
                    >
                      <Archive className="size-4" aria-hidden />
                      <span className={gu}>{t("draw.archive")}</span>
                    </Button>
                  ) : null}
                  {c.archived ? (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void call(() => api<List>(`/api/merchant/lucky-draws/${c.id}`, { method: "PATCH", body: { action: "restore" } }))}
                    >
                      <ArchiveRestore className="size-4" aria-hidden />
                      <span className={gu}>{t("draw.restore")}</span>
                    </Button>
                  ) : null}
                  {c.bills === 0 ? (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(t("draw.deleteConfirm", { name: name(c) })))
                          void call(() => api<List>(`/api/merchant/lucky-draws/${c.id}`, { method: "DELETE" }));
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden />
                      <span className={gu}>{t("draw.delete")}</span>
                    </Button>
                  ) : null}
                </div>
                {c.status === "ended" && targetMissed ? <p className={cx("mt-2 text-sm text-decline", gu)}>{t("draw.targetMissed")}</p> : null}
                {c.status === "ended" && !c.tickets ? <p className={cx("mt-2 text-sm text-stone", gu)}>{t("draw.noTickets")}</p> : null}
                {c.status === "ended" && c.tickets && !targetMissed ? <p className={cx("mt-2 text-sm text-stone", gu)}>{t("draw.drawHint")}</p> : null}
                {!c.archived && c.autoArchiveAt ? (
                  <p className={cx("mt-2 text-xs text-stone", gu)}>{t("draw.autoArchiveOn", { date: showDate(c.autoArchiveAt, lang) })}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {showing ? <DrawShow draw={showing} shop={shop} live={show!.live} onClose={() => setShow(null)} /> : null}
      {practice && practiceShow ? <DrawShow draw={practice.draw} shop={shop} live={false} practice onClose={() => setPracticeShow(false)} /> : null}

      <Sheet open={practice !== null && !practiceShow} onClose={() => setPractice(null)} title={t("draw.practice.title")} closeLabel={t("common.close")}>
        {practice ? (
          <div className="flex flex-col gap-4 pb-1">
            <p className={cx("text-[15px] leading-relaxed text-stone", gu)}>{t("draw.practice.intro")}</p>
            <div>
              <p className={cx("mb-2 text-sm font-semibold", gu)}>{t("draw.practice.checkTitle")}</p>
              <ul className="flex flex-col gap-2" data-practice-checks>
                {practice.checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2.5 text-[15px]" data-check={c.key} data-state={c.state}>
                    <span
                      className={cx(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                        c.state === "ok" && "bg-approve-soft text-approve",
                        c.state === "todo" && "bg-black/[0.06] text-stone",
                        c.state === "warn" && "bg-amber-100 text-amber-700",
                        c.state === "fail" && "bg-decline-soft text-decline",
                      )}
                      aria-hidden
                    >
                      {c.state === "ok" ? (
                        <Check className="size-3.5" strokeWidth={3} />
                      ) : c.state === "todo" ? (
                        <Circle className="size-2.5" />
                      ) : c.state === "warn" ? (
                        <AlertTriangle className="size-3" />
                      ) : (
                        <X className="size-3.5" strokeWidth={3} />
                      )}
                    </span>
                    <span className={cx("leading-snug", gu)}>{checkText(c)}</span>
                  </li>
                ))}
              </ul>
            </div>
            {practice.sample ? <Notice className={gu}>{t("draw.practice.sampleTickets")}</Notice> : null}
            <Notice tone="warn" className={gu}>
              {t("draw.practice.notReal")}
            </Notice>
            <Button block variant="accent" disabled={!practice.draw.winners.length} onClick={() => setPracticeShow(true)}>
              <Play className="size-4" aria-hidden />
              <span className={gu}>{t("draw.practice.start")}</span>
            </Button>
          </div>
        ) : null}
      </Sheet>

      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0])} />
      <Sheet open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? t("draw.edit") : t("draw.new")} closeLabel={t("common.close")}>
        {draft ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Field label={t("draw.name")}>
              {(id) => <Input id={id} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={80} required placeholder="Mega Week Draw" />}
            </Field>
            <Field label={t("draw.nameGu")} optional={t("common.optional")}>
              {(id) => <Input id={id} value={draft.titleGu} onChange={(e) => setDraft({ ...draft, titleGu: e.target.value })} maxLength={80} className="font-gu" placeholder="મેગા વીક ડ્રૉ" />}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("draw.start")}>
                {(id) => <Input id={id} type="date" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} required />}
              </Field>
              <Field label={t("draw.end")}>
                {(id) => <Input id={id} type="date" value={draft.endDate} min={draft.startDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} required />}
              </Field>
            </div>

            <fieldset className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3">
              <legend className={cx("px-1 text-sm font-semibold", gu)}>{t("draw.prizes")}</legend>
              <p className={cx("-mt-1 text-sm text-stone", gu)}>{t("draw.prizesHint")}</p>
              {draft.prizes.map((p, i) => (
                <div key={i} className="rounded-xl border border-line bg-paper/60 px-3 py-3">
                  <div className="flex items-center gap-2">
                    <span className="num inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-accent px-2 text-xs font-bold text-accent-ink">#{i + 1}</span>
                    <div role="radiogroup" aria-label={t("draw.prizeKind")} className="flex rounded-lg border border-line bg-card p-0.5">
                      {(["CASH", "ITEM"] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          role="radio"
                          aria-checked={p.kind === k}
                          onClick={() => setPrize(i, { kind: k })}
                          className={cx("h-8 rounded-md px-3 text-sm font-medium", p.kind === k ? "bg-accent text-accent-ink" : "text-stone", gu)}
                        >
                          {t(k === "CASH" ? "draw.kindCash" : "draw.kindItem")}
                        </button>
                      ))}
                    </div>
                    <span className="flex-1" />
                    <button type="button" aria-label={t("draw.moveUp")} disabled={i === 0} onClick={() => movePrize(i, -1)} className="inline-flex size-8 items-center justify-center rounded-lg text-stone hover:bg-black/[0.05] disabled:opacity-30">
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" aria-label={t("draw.moveDown")} disabled={i === draft.prizes.length - 1} onClick={() => movePrize(i, 1)} className="inline-flex size-8 items-center justify-center rounded-lg text-stone hover:bg-black/[0.05] disabled:opacity-30">
                      <ArrowDown className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("draw.removePrize")}
                      disabled={draft.prizes.length === 1}
                      onClick={() => setDraft({ ...draft, prizes: draft.prizes.filter((_, j) => j !== i) })}
                      className="inline-flex size-8 items-center justify-center rounded-lg text-stone hover:bg-black/[0.05] disabled:opacity-30"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-[minmax(0,1fr)_88px] gap-3">
                    {p.kind === "CASH" ? (
                      <Field label={t("draw.amount")}>
                        {(id) => <Input id={id} type="number" inputMode="numeric" min={1} required className="num" value={p.amount} onChange={(e) => setPrize(i, { amount: e.target.value })} placeholder="500" />}
                      </Field>
                    ) : (
                      <Field label={t("draw.itemName")}>
                        {(id) => <Input id={id} value={p.title} maxLength={80} required onChange={(e) => setPrize(i, { title: e.target.value })} placeholder="Bluetooth earbuds" />}
                      </Field>
                    )}
                    <Field label={t("draw.quantity")}>
                      {(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={MAX_WINNERS} required className="num" value={p.quantity} onChange={(e) => setPrize(i, { quantity: e.target.value })} />}
                    </Field>
                  </div>
                  <div className="mt-3">
                    <Field label={p.kind === "CASH" ? t("draw.cashNote") : t("draw.itemNameGu")} optional={t("common.optional")}>
                      {(id) =>
                        p.kind === "CASH" ? (
                          <Input id={id} value={p.title} maxLength={40} onChange={(e) => setPrize(i, { title: e.target.value })} placeholder={t("draw.cashNotePlaceholder")} />
                        ) : (
                          <Input id={id} value={p.titleGu} maxLength={80} className="font-gu" onChange={(e) => setPrize(i, { titleGu: e.target.value })} placeholder="બ્લૂટૂથ ઇયરબડ્સ" />
                        )
                      }
                    </Field>
                  </div>
                  {p.kind === "ITEM" ? (
                    <div className="mt-3 flex items-center gap-3">
                      {p.imageUrl ? (
                        <span className="relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.imageUrl} alt="" className="size-14 rounded-lg object-cover" />
                          <button
                            type="button"
                            aria-label={t("menuAdmin.removePhoto")}
                            onClick={() => setPrize(i, { imageUrl: null })}
                            className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full border border-line bg-card"
                          >
                            <X className="size-3.5" />
                          </button>
                        </span>
                      ) : null}
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={uploading === i}
                        onClick={() => {
                          photoRow.current = i;
                          fileRef.current?.click();
                        }}
                      >
                        <Camera className="size-4" aria-hidden />
                        <span className={gu}>{p.imageUrl ? t("menuAdmin.changePhoto") : t("menuAdmin.addPhoto")}</span>
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
              {draft.prizes.length < MAX_PRIZES ? (
                <Button variant="secondary" onClick={() => setDraft({ ...draft, prizes: [...draft.prizes, emptyPrize()] })}>
                  <Plus className="size-4" aria-hidden />
                  <span className={gu}>{t("draw.addPrize")}</span>
                </Button>
              ) : null}
              <p className={cx("num rounded-lg bg-paper px-3 py-2 text-sm font-medium", gu)}>
                {t("draw.prizeSummary", { w: draftWinners })}
                {draftCash ? ` · ${t("draw.cashTotal", { total: formatINR(draftCash) })}` : ""}
                {draftCash && draftTarget ? ` · ${t("draw.ofTarget", { pct: Math.round((draftCash / draftTarget) * 1000) / 10 })}` : ""}
              </p>
              <div className="flex items-center justify-between gap-3">
                <span className={cx("text-[15px]", gu)}>
                  {t("draw.oneWin")}
                  <span className="block text-sm text-stone">{t("draw.oneWinHint")}</span>
                </span>
                <Switch checked={draft.oneWinPerCustomer} label={t("draw.oneWin")} onChange={(v) => setDraft({ ...draft, oneWinPerCustomer: v })} />
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3">
              <legend className={cx("px-1 text-sm font-semibold", gu)}>{t("draw.tickets")}</legend>
              <Field label={t("draw.minBill")} hint={t("draw.minBillHint")}>
                {(id) => <Input id={id} type="number" inputMode="numeric" min={1} className="num" value={draft.minBill} onChange={(e) => setDraft({ ...draft, minBill: e.target.value })} required />}
              </Field>
              <Field label={t("draw.perAmount")} hint={t("draw.perAmountHint")} optional={t("common.optional")}>
                {(id) => <Input id={id} type="number" inputMode="numeric" min={1} className="num" value={draft.perAmount} onChange={(e) => setDraft({ ...draft, perAmount: e.target.value })} />}
              </Field>
              {draft.perAmount.trim() ? (
                <Field label={t("draw.maxTickets")}>
                  {(id) => <Input id={id} type="number" inputMode="numeric" min={1} max={50} className="num" value={draft.maxTicketsPerBill} onChange={(e) => setDraft({ ...draft, maxTicketsPerBill: e.target.value })} />}
                </Field>
              ) : null}
            </fieldset>

            <fieldset className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3">
              <legend className={cx("px-1 text-sm font-semibold", gu)}>{t("draw.targetGroup")}</legend>
              <Field label={t("draw.target")} hint={t("draw.targetHint")} optional={t("common.optional")}>
                {(id) => <Input id={id} type="number" inputMode="numeric" min={1} className="num" value={draft.targetAmount} onChange={(e) => setDraft({ ...draft, targetAmount: e.target.value })} placeholder="150000" />}
              </Field>
              {draft.targetAmount.trim() ? (
                <div className="flex items-center justify-between gap-3">
                  <span className={cx("text-[15px]", gu)}>{t("draw.needsTarget")}</span>
                  <Switch checked={draft.drawNeedsTarget} label={t("draw.needsTarget")} onChange={(v) => setDraft({ ...draft, drawNeedsTarget: v })} />
                </div>
              ) : null}
            </fieldset>

            <Button type="submit" loading={busy}>
              <span className={gu}>{t("common.save")}</span>
            </Button>
          </form>
        ) : null}
      </Sheet>
    </div>
  );
}
