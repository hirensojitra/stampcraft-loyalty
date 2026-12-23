"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarRange, Pencil, Plus, Square, Ticket, Trash2, Trophy } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatINR } from "@/lib/billing-shared";
import { formatPhone } from "@/lib/phone";
import type { LuckyDrawAdminItem } from "@/lib/lucky-draw";
import { useI18n } from "../i18n-provider";
import { Button, Field, Input, Notice, Sheet, Switch, cx, useToast } from "../ui";

type List = { draws: LuckyDrawAdminItem[] };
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
  prize: string;
  prizeGu: string;
  drawNeedsTarget: boolean;
};

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const showDay = (d: string, lang: string) =>
  new Intl.DateTimeFormat(lang === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const wholeNumber = (v: string) => (v.trim() ? Math.round(Number(v)) : null);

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

export function LuckyDrawAdmin({ initial, settings }: { initial: LuckyDrawAdminItem[]; settings: LuckyDrawSettings }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [list, setList] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      prize: "",
      prizeGu: "",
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
      prize: c.prize,
      prizeGu: c.prizeGu ?? "",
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
      prize: draft.prize,
      prizeGu: draft.prizeGu || null,
      drawNeedsTarget: Boolean(target) && draft.drawNeedsTarget,
    };
    const ok = await call(
      () => api<List>(draft.id ? `/api/merchant/lucky-draws/${draft.id}` : "/api/merchant/lucky-draws", { method: draft.id ? "PATCH" : "POST", body }),
      t("common.saved"),
    );
    if (ok) setDraft(null);
  }

  const ruleText = (c: { minBill: number; perAmount: number | null; maxTicketsPerBill: number }) =>
    c.perAmount
      ? t("draw.rulePer", { min: formatINR(c.minBill), per: formatINR(c.perAmount), max: c.maxTicketsPerBill })
      : t("draw.ruleOne", { min: formatINR(c.minBill) });

  return (
    <div>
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

      {!list.length ? (
        <p className={cx("mt-4 rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-stone", gu)}>{t("draw.none")}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {list.map((c) => {
            const pct = c.targetAmount ? Math.min(100, Math.round((c.turnover / c.targetAmount) * 100)) : null;
            const targetMissed = c.drawNeedsTarget && c.targetAmount != null && c.turnover < c.targetAmount;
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
                    <p className={cx("mt-1 text-sm", gu)}>
                      <span className="text-stone">{t("draw.prize")}: </span>
                      <span className="font-semibold">{lang === "gu" && c.prizeGu ? c.prizeGu : c.prize}</span>
                    </p>
                  </div>
                  <span className={cx("rounded-full border px-2.5 py-0.5 text-xs font-semibold", STATUS_TONE[c.status], gu)}>{t(`draw.status.${c.status}`)}</span>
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

                {c.winner ? (
                  <div className="mt-3 flex items-start gap-3 rounded-lg border border-accent/30 bg-accent/[0.06] px-3 py-3">
                    <Trophy className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
                    <div className={cx("text-sm", gu)}>
                      <p className="font-semibold">{t("draw.winner", { name: c.winner.name, n: c.winner.ticketNo })}</p>
                      <p className="num text-stone">
                        {formatPhone(c.winner.phone)}
                        {c.winner.claimCode ? ` · ${t("draw.claimCode")} ${c.winner.claimCode}` : ""}
                        {c.winner.claimed ? ` · ${t("draw.handedOver")}` : ""}
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  {c.status === "ended" ? (
                    <Button
                      disabled={busy || targetMissed || !c.tickets}
                      onClick={() => {
                        if (window.confirm(t("draw.drawConfirm", { n: c.tickets })))
                          void call(() => api<List>(`/api/merchant/lucky-draws/${c.id}/draw`, { method: "POST" }), t("draw.drawn"));
                      }}
                    >
                      <Ticket className="size-4" aria-hidden />
                      <span className={gu}>{t("draw.draw")}</span>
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
              </li>
            );
          })}
        </ul>
      )}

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
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className={cx("text-[15px]", gu)}>{t("draw.needsTarget")}</span>
                    <Switch checked={draft.drawNeedsTarget} label={t("draw.needsTarget")} onChange={(v) => setDraft({ ...draft, drawNeedsTarget: v })} />
                  </div>
                </>
              ) : null}
            </fieldset>

            <Field label={t("draw.prize")} hint={t("draw.prizeHint")}>
              {(id) => <Input id={id} value={draft.prize} onChange={(e) => setDraft({ ...draft, prize: e.target.value })} maxLength={80} required placeholder="₹10,000 cash" />}
            </Field>
            <Field label={t("draw.prizeGu")} optional={t("common.optional")}>
              {(id) => <Input id={id} value={draft.prizeGu} onChange={(e) => setDraft({ ...draft, prizeGu: e.target.value })} maxLength={80} className="font-gu" placeholder="₹10,000 રોકડ" />}
            </Field>

            <Button type="submit" loading={busy}>
              <span className={gu}>{t("common.save")}</span>
            </Button>
          </form>
        ) : null}
      </Sheet>
    </div>
  );
}
