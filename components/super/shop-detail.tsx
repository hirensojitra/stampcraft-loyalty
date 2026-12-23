"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeIndianRupee,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  KeyRound,
  Lock,
  Pause,
  Pencil,
  Play,
  Plus,
  Settings2,
  Trash2,
  Undo2,
} from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { METHOD_LABEL, PAYMENT_METHODS, SETUP_LABEL, addMonths, formatINR, formatMoney } from "@/lib/billing-shared";
import { formatPhone } from "@/lib/phone";
import { SKINS, SKIN_LIST, type SkinId } from "@/lib/skins";
import type { SuperShopRow } from "@/lib/super-data";
import { Button, Field, Input, Notice, Sheet, Switch, Textarea, cx, useToast } from "../ui";
import { PageHeader, Panel, Pill, Stat, StatusPill, day, inputDate, relative, shortDay } from "./kit";
import { OneTimePassword } from "./people";
import type { PlanRow } from "./plans";
import { CategoryPill } from "./shops-list";
import type { CategoryRow } from "@/lib/categories";
import { StandeeGenerator } from "../admin/standee";

interface PaymentRow {
  id: string;
  receiptNo: number;
  amount: number;
  method: (typeof PAYMENT_METHODS)[number];
  reference: string | null;
  paidAt: string;
  periodStart: string;
  periodEnd: string;
  note: string | null;
  planName: string | null;
  recordedBy: string | null;
  voidedAt: string | null;
  voidReason: string | null;
}

interface NoteRow {
  id: string;
  body: string;
  followUpAt: string | null;
  doneAt: string | null;
  authorName: string;
  createdAt: string;
}

interface PersonRow {
  id: string;
  name: string;
  phone: string;
  role: "SHOP_OWNER" | "STAFF" | "SUPER_ADMIN";
  isActive: boolean;
  lastLoginAt: string | null;
}

interface Detail {
  shop: SuperShopRow;
  payments: PaymentRow[];
  notes: NoteRow[];
  people: PersonRow[];
  weeks: { start: string; stamps: number; customers: number }[];
  log: { id: string; actorName: string; summary: string; createdAt: string }[];
}

const DAY = 24 * 3600 * 1000;

export function ShopDetail({ id, appUrl }: { id: string; appUrl: string }) {
  const toast = useToast();
  const [data, setData] = useState<Detail | null>(null);
  const [missing, setMissing] = useState(false);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [sheet, setSheet] = useState<"plan" | "payment" | "edit" | null>(null);
  const [voiding, setVoiding] = useState<PaymentRow | null>(null);
  const [reset, setReset] = useState<{ person: PersonRow; password: string | null } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Detail>(`/api/super/shops/${id}`));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setMissing(true);
      else throw err;
    }
  }, [id]);

  useEffect(() => {
    load().catch(() => setMissing(true));
    api<{ plans: PlanRow[] }>("/api/super/plans")
      .then((r) => setPlans(r.plans))
      .catch(() => undefined);
  }, [load]);

  if (missing) {
    return (
      <div className="py-16 text-center">
        <p className="text-lg font-medium">Shop not found</p>
        <Link href="/super-admin/shops" className="mt-3 inline-block text-stone underline underline-offset-4">
          Back to shops
        </Link>
      </div>
    );
  }
  if (!data) return <p className="py-16 text-center text-stone">Loading…</p>;

  const { shop } = data;
  const sub = shop.subscription;
  const owner = data.people.find((p) => p.role === "SHOP_OWNER");

  async function toggleLive() {
    try {
      await api(`/api/super/shops/${shop.id}`, { method: "PATCH", body: { isActive: !shop.isActive } });
      toast(shop.isActive ? `${shop.name} paused` : `${shop.name} is live`, "success");
      await load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not update", "error");
    }
  }

  async function resetPassword(person: PersonRow) {
    try {
      const res = await api<{ password: string | null }>(`/api/super/users/${person.id}/password`, { body: { password: "" } });
      setReset({ person, password: res.password });
      void load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not reset the password", "error");
    }
  }

  const done = shop.setup.filter((s) => s.done).length;

  return (
    <>
      <Link href="/super-admin/shops" className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-full pr-3 text-sm text-stone hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Shops
      </Link>
      <PageHeader
        title={shop.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{owner ? `${owner.name} · ${formatPhone(owner.phone)}` : "No owner"}</span>
            <span className="text-muted">Since {day(shop.createdAt)}</span>
          </span>
        }
        actions={
          <>
            <a
              href={`/s/${shop.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-[var(--r-btn,0.75rem)] border border-line bg-card px-4 text-[15px] font-medium hover:border-line-strong"
            >
              <ExternalLink className="size-4" aria-hidden />
              Customer page
            </a>
            {owner ? (
              <Button variant="secondary" onClick={() => void resetPassword(owner)}>
                <KeyRound className="size-4" aria-hidden />
                Reset owner password
              </Button>
            ) : null}
            <Button variant={shop.isActive ? "decline" : "approve"} onClick={() => void toggleLive()}>
              {shop.isActive ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              {shop.isActive ? "Pause shop" : "Make live"}
            </Button>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap gap-1.5">
        {!shop.isActive ? <Pill tone="bad">Paused: owner, staff and customers are blocked</Pill> : null}
        <CategoryPill category={shop.category} />
        <StatusPill status={sub.status} />
        {shop.plan ? <Pill tone="info">{shop.plan.name}</Pill> : null}
        {sub.locked ? (
          <Pill tone="bad">
            <Lock className="mr-1 size-3" aria-hidden />
            Owner settings locked
          </Pill>
        ) : null}
        {shop.health.atRisk ? <Pill tone="bad">{shop.health.reason}</Pill> : null}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Customers" value={shop.customers.toLocaleString("en-IN")} />
        <Stat
          label="Stamps, 14 days"
          value={shop.health.stamps14d.toLocaleString("en-IN")}
          hint={`${shop.health.stampsPrev14d.toLocaleString("en-IN")} the 14 days before`}
          tone={shop.health.atRisk ? "bad" : undefined}
        />
        <Stat label="Rewards handed over" value={shop.rewardsRedeemed.toLocaleString("en-IN")} />
        <Stat label="Last stamp" value={<span className="text-[20px]">{relative(shop.health.lastStampAt)}</span>} />
        <Stat
          label="WhatsApp this month"
          value={formatMoney(shop.whatsapp.costThisMonth)}
          hint={`${shop.whatsapp.otpThisMonth} codes · ${shop.whatsapp.rewardThisMonth}${shop.whatsapp.monthlyLimit != null ? `/${shop.whatsapp.monthlyLimit}` : ""} alerts`}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel
            title="Plan and billing"
            action={
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setSheet("plan")}>
                  <Settings2 className="size-4" aria-hidden />
                  Plan and limits
                </Button>
                <Button size="sm" onClick={() => setSheet("payment")}>
                  <BadgeIndianRupee className="size-4" aria-hidden />
                  Record payment
                </Button>
              </div>
            }
          >
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 px-5 py-4 text-[15px] sm:grid-cols-2">
              <Row label="Plan" value={shop.plan ? `${shop.plan.name} · ${formatINR(shop.plan.priceMonthly)}/mo` : "No plan"} />
              <Row
                label={sub.status === "trial" ? "Trial ends" : "Paid until"}
                value={
                  sub.endsAt
                    ? `${day(sub.endsAt)}${sub.daysLeft != null ? (sub.daysLeft >= 0 ? ` · ${sub.daysLeft} day${sub.daysLeft === 1 ? "" : "s"} left` : ` · ${-sub.daysLeft} day${sub.daysLeft === -1 ? "" : "s"} ago`) : ""}`
                    : "Not set"
                }
              />
              {sub.graceEndsAt ? <Row label="Grace period ends" value={day(sub.graceEndsAt)} /> : null}
              <Row
                label="Limits"
                value={[
                  shop.limits.maxOffers == null ? "any offers" : `${shop.limits.maxOffers} offer${shop.limits.maxOffers === 1 ? "" : "s"}`,
                  shop.limits.maxStaff == null ? "any staff" : `${shop.limits.maxStaff} staff`,
                  shop.limits.rewardImages ? "photos" : "no photos",
                  shop.limits.welcomeStamps ? "welcome stamps" : "no welcome stamps",
                  shop.limits.scratchCard ? "scratch cards" : "no scratch cards",
                  shop.limits.digitalMenu ? "menu" : "no menu",
                  shop.limits.luckyDraw ? "lucky draws" : "no lucky draws",
                  shop.limits.standeePro ? "premium standees" : "basic standee",
                ].join(" · ")}
              />
              <Row
                label="Customer page"
                value={[shop.modules.stamp && "Stamp card", shop.modules.scratch && "Scratch card", shop.modules.menu && "Menu", shop.modules.luckyDraw && "Lucky draw"].filter(Boolean).join(", ") || "Nothing switched on"}
              />
              <Row label="Card styles" value={shop.allowedSkins.map((s) => SKINS[s].name).join(", ")} />
              <Row
                label="WhatsApp alerts"
                value={!shop.whatsapp.rewardAlertsAllowed ? "Blocked" : shop.whatsapp.monthlyLimit != null ? `${shop.whatsapp.monthlyLimit} a month` : "No limit"}
              />
            </dl>
            <div className="border-t border-line">
              <p className="px-5 pb-1 pt-4 text-sm font-medium text-stone">Payments</p>
              {data.payments.length === 0 ? (
                <p className="px-5 pb-5 text-stone">No payments yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.payments.map((p) => (
                    <li key={p.id} className={cx("flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3", p.voidedAt && "text-muted")}>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className={cx("num font-medium", p.voidedAt && "line-through")}>{formatINR(p.amount)}</span>
                          <span className="text-sm text-stone">
                            {METHOD_LABEL[p.method]}
                            {p.reference ? ` · ${p.reference}` : ""} · {day(p.paidAt)}
                          </span>
                          {p.voidedAt ? <Pill tone="bad">Cancelled</Pill> : null}
                        </p>
                        <p className="num text-sm text-stone">
                          Covers {day(p.periodStart)} – {day(p.periodEnd)}
                          {p.planName ? ` · ${p.planName}` : ""}
                        </p>
                        {p.voidReason ? <p className="text-sm">Reason: {p.voidReason}</p> : null}
                      </div>
                      <a
                        href={`/receipt/${p.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-medium hover:border-line-strong"
                      >
                        <FileText className="size-4" aria-hidden />
                        <span className="num">#{p.receiptNo}</span>
                      </a>
                      {!p.voidedAt ? (
                        <button
                          type="button"
                          onClick={() => setVoiding(p)}
                          aria-label={`Cancel receipt ${p.receiptNo}`}
                          className="inline-flex size-9 items-center justify-center rounded-full text-stone hover:bg-decline-soft hover:text-decline"
                        >
                          <Undo2 className="size-4" aria-hidden />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>

          <Panel title="Usage, last 12 weeks">
            <TrendChart weeks={data.weeks} />
          </Panel>

          <Panel title="QR standee" action={<Pill tone={shop.limits.standeePro ? "good" : "neutral"}>{shop.limits.standeePro ? "Premium" : "Basic"}</Pill>}>
            <div className="px-5 py-4">
              <p className="mb-4 text-sm text-stone">
                {shop.limits.standeePro
                  ? "The owner can use every design and size."
                  : "The owner can print the Classic design in A5 or A4. You can download any design here, for example to print one for them."}
              </p>
              <StandeeGenerator
                slug={shop.slug}
                appUrl={appUrl || null}
                name={shop.name}
                nameGu={shop.nameGu}
                tagline={shop.tagline}
                accent={shop.themeAccent}
                pro={shop.limits.standeePro}
                admin
              />
            </div>
          </Panel>

          <Notes shopId={shop.id} notes={data.notes} onChange={load} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Setup" action={<span className="num text-sm text-stone">{done}/{shop.setup.length}</span>}>
            <ul className="px-5 py-3">
              {shop.setup.map((s) => (
                <li key={s.key} className={cx("flex items-center gap-2.5 py-1.5 text-[15px]", s.done ? "text-ink" : "text-stone")}>
                  {s.done ? <CheckCircle2 className="size-[18px] text-approve" aria-hidden /> : <Circle className="size-[18px] text-line-strong" aria-hidden />}
                  {SETUP_LABEL[s.key]}
                  <span className="sr-only">{s.done ? "done" : "not done"}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title="Shop"
            action={
              <Button size="sm" variant="ghost" onClick={() => setSheet("edit")}>
                <Pencil className="size-4" aria-hidden />
                Edit
              </Button>
            }
          >
            <dl className="flex flex-col gap-3 px-5 py-4 text-[15px]">
              <Row label="Customer link" value={<a href={`/s/${shop.slug}`} target="_blank" rel="noopener noreferrer" className="break-all underline-offset-4 hover:underline">{`${appUrl}/s/${shop.slug}`}</a>} />
              {shop.nameGu ? <Row label="Gujarati name" value={<span className="font-gu">{shop.nameGu}</span>} /> : null}
              <Row label="Category" value={shop.category?.name ?? "Not set"} />
              <Row label="Customer style" value={SKINS[shop.customerSkin].name} />
            </dl>
          </Panel>

          <Panel title="People" action={<Link href={`/super-admin/people?shop=${shop.id}`} className="text-sm font-medium text-stone hover:text-ink">Manage</Link>}>
            <ul className="divide-y divide-line">
              {data.people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className={cx("truncate font-medium", !p.isActive && "text-muted line-through")}>{p.name}</p>
                    <p className="num truncate text-sm text-stone">
                      {p.role === "SHOP_OWNER" ? "Owner" : "Staff"} · {formatPhone(p.phone)} · {p.lastLoginAt ? `signed in ${relative(p.lastLoginAt)}` : "never signed in"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void resetPassword(p)}
                    aria-label={`Reset password for ${p.name}`}
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-stone hover:bg-black/[0.04] hover:text-ink"
                  >
                    <KeyRound className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
              {!data.people.length ? <li className="px-5 py-4 text-stone">No logins.</li> : null}
            </ul>
          </Panel>

          <Panel title="Activity">
            {data.log.length ? (
              <ul className="flex flex-col gap-3 px-5 py-4">
                {data.log.map((a) => (
                  <li key={a.id} className="text-sm">
                    <p className="text-ink">{a.summary}</p>
                    <p className="text-stone">
                      {a.actorName} · {relative(a.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-stone">No changes recorded yet.</p>
            )}
          </Panel>
        </div>
      </div>

      <PlanSheet open={sheet === "plan"} onClose={() => setSheet(null)} shop={shop} plans={plans} onSaved={load} />
      <PaymentSheet open={sheet === "payment"} onClose={() => setSheet(null)} shop={shop} onSaved={load} />
      <EditSheet open={sheet === "edit"} onClose={() => setSheet(null)} shop={shop} appUrl={appUrl} onSaved={load} />
      <VoidSheet payment={voiding} onClose={() => setVoiding(null)} onSaved={load} />
      <Sheet open={reset !== null} onClose={() => setReset(null)} title="New password">
        {reset?.password ? (
          <OneTimePassword name={reset.person.name} password={reset.password} onDone={() => setReset(null)} />
        ) : (
          <Notice tone="success">Password reset.</Notice>
        )}
      </Sheet>
    </>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-stone">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}

function TrendChart({ weeks }: { weeks: Detail["weeks"] }) {
  const max = Math.max(1, ...weeks.map((w) => w.stamps));
  const total = weeks.reduce((n, w) => n + w.stamps, 0);
  const newCustomers = weeks.reduce((n, w) => n + w.customers, 0);
  return (
    <div className="px-5 pb-4 pt-5">
      <p className="mb-4 text-sm text-stone">
        <span className="num font-medium text-ink">{total.toLocaleString("en-IN")}</span> stamps and{" "}
        <span className="num font-medium text-ink">{newCustomers.toLocaleString("en-IN")}</span> new customers in 12 weeks
      </p>
      <div className="flex h-36 items-end gap-1.5" role="img" aria-label={`Stamps per week: ${weeks.map((w) => w.stamps).join(", ")}`}>
        {weeks.map((w, i) => (
          <div key={w.start} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
            <span className="num pointer-events-none absolute -top-1 left-1/2 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-paper group-hover:block">
              {w.stamps} stamps · {w.customers} new
            </span>
            <span
              className={cx("block w-full rounded-t-md", i === weeks.length - 1 ? "bg-accent" : "bg-accent/45")}
              style={{ height: `${Math.max(w.stamps ? 4 : 2, (w.stamps / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-stone">
        <span>{shortDay(weeks[0]?.start)}</span>
        <span>This week</span>
      </div>
    </div>
  );
}

// ─── Notes ───────────────────────────────────────────────────────────────

function Notes({ shopId, notes, onChange }: { shopId: string; notes: NoteRow[]; onChange: () => Promise<void> }) {
  const toast = useToast();
  const [body, setBody] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await api(`/api/super/shops/${shopId}/notes`, { body: { body, followUpAt: followUp || null } });
      setBody("");
      setFollowUp("");
      await onChange();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not save the note", "error");
    } finally {
      setBusy(false);
    }
  }

  async function setDone(note: NoteRow, done: boolean) {
    await api(`/api/super/notes/${note.id}`, { method: "PATCH", body: { done } }).catch(() => undefined);
    await onChange();
  }

  async function remove(note: NoteRow) {
    await api(`/api/super/notes/${note.id}`, { method: "DELETE" }).catch(() => undefined);
    await onChange();
  }

  const today = Date.now();
  return (
    <Panel title="Private notes">
      <form onSubmit={add} className="flex flex-col gap-3 border-b border-line px-5 py-4">
        <label className="sr-only" htmlFor="note-body">
          New note
        </label>
        <Textarea id="note-body" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Call notes, promises, anything to remember. Only super admins see these." maxLength={2000} />
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-1 basis-48 flex-col gap-1 text-sm font-medium">
            Follow up on <span className="sr-only">(optional)</span>
            <Input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} min={inputDate(new Date())} className="h-11" />
          </label>
          <Button type="submit" loading={busy} disabled={!body.trim()}>
            <Plus className="size-4" aria-hidden />
            Add note
          </Button>
        </div>
      </form>
      {notes.length ? (
        <ul className="divide-y divide-line">
          {notes.map((n) => {
            const due = !n.doneAt && n.followUpAt && new Date(n.followUpAt).getTime() < today + DAY;
            return (
              <li key={n.id} className={cx("flex items-start gap-3 px-5 py-3", n.doneAt && "opacity-60")}>
                <button
                  type="button"
                  onClick={() => void setDone(n, !n.doneAt)}
                  aria-label={n.doneAt ? "Mark as not done" : "Mark as done"}
                  aria-pressed={!!n.doneAt}
                  className={cx(
                    "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full border",
                    n.doneAt ? "border-approve bg-approve text-white" : "border-line-strong hover:border-ink",
                  )}
                >
                  {n.doneAt ? <Check className="size-3.5" aria-hidden /> : null}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cx("whitespace-pre-line text-[15px]", n.doneAt && "line-through decoration-1")}>{n.body}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-stone">
                    {n.authorName} · {relative(n.createdAt)}
                    {n.followUpAt && !n.doneAt ? <Pill tone={due ? "warn" : "neutral"}>Follow up {day(n.followUpAt)}</Pill> : null}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void remove(n)}
                  aria-label="Delete note"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-decline-soft hover:text-decline"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-5 py-4 text-sm text-stone">No notes yet.</p>
      )}
    </Panel>
  );
}

// ─── Plan and limits ─────────────────────────────────────────────────────

interface LimitsForm {
  planId: string;
  trialEndsAt: string;
  paidUntil: string;
  maxOffers: string;
  maxStaff: string;
  rewardImagesAllowed: boolean;
  welcomeStampsAllowed: boolean;
  standeeProAllowed: boolean;
  scratchAllowed: boolean;
  menuAllowed: boolean;
  luckyDrawAllowed: boolean;
  allowedSkins: SkinId[];
  waRewardAlertsAllowed: boolean;
  waMonthlyLimit: string;
}

const n = (v: string) => (v.trim() === "" ? null : Math.round(Number(v)));
const s = (v: number | null) => (v == null ? "" : String(v));

function PlanSheet({ open, onClose, shop, plans, onSaved }: { open: boolean; onClose: () => void; shop: SuperShopRow; plans: PlanRow[]; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const initial = useMemo<LimitsForm>(
    () => ({
      planId: shop.plan?.id ?? "",
      trialEndsAt: inputDate(shop.trialEndsAt),
      paidUntil: inputDate(shop.paidUntil),
      maxOffers: s(shop.limits.maxOffers),
      maxStaff: s(shop.limits.maxStaff),
      rewardImagesAllowed: shop.limits.rewardImages,
      welcomeStampsAllowed: shop.limits.welcomeStamps,
      standeeProAllowed: shop.limits.standeePro,
      scratchAllowed: shop.limits.scratchCard,
      menuAllowed: shop.limits.digitalMenu,
      luckyDrawAllowed: shop.limits.luckyDraw,
      allowedSkins: shop.allowedSkins,
      waRewardAlertsAllowed: shop.whatsapp.rewardAlertsAllowed,
      waMonthlyLimit: s(shop.whatsapp.monthlyLimit),
    }),
    [shop],
  );
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setForm(initial);
      setError(null);
    }
  }, [open, initial]);

  function pickPlan(planId: string) {
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return setForm((f) => ({ ...f, planId }));
    setForm((f) => ({
      ...f,
      planId,
      maxOffers: s(plan.maxOffers),
      maxStaff: s(plan.maxStaff),
      rewardImagesAllowed: plan.rewardImages,
      welcomeStampsAllowed: plan.welcomeStamps,
      standeeProAllowed: plan.standeePro,
      scratchAllowed: plan.scratchCard,
      menuAllowed: plan.digitalMenu,
      luckyDrawAllowed: plan.luckyDraw,
      allowedSkins: plan.allowedSkins,
      waRewardAlertsAllowed: plan.rewardAlerts,
      waMonthlyLimit: s(plan.waMonthlyLimit),
    }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const planChanged = form.planId !== (shop.plan?.id ?? "");
      await api(`/api/super/shops/${shop.id}`, {
        method: "PATCH",
        body: {
          ...(planChanged ? { planId: form.planId || null } : {}),
          trialEndsAt: form.trialEndsAt || null,
          paidUntil: form.paidUntil || null,
          maxOffers: n(form.maxOffers),
          maxStaff: n(form.maxStaff),
          rewardImagesAllowed: form.rewardImagesAllowed,
          welcomeStampsAllowed: form.welcomeStampsAllowed,
          standeeProAllowed: form.standeeProAllowed,
          scratchAllowed: form.scratchAllowed,
          menuAllowed: form.menuAllowed,
          luckyDrawAllowed: form.luckyDrawAllowed,
          allowedSkins: form.allowedSkins,
          waRewardAlertsAllowed: form.waRewardAlertsAllowed,
          waMonthlyLimit: form.waRewardAlertsAllowed ? n(form.waMonthlyLimit) : shop.whatsapp.monthlyLimit,
        },
      });
      toast("Plan and limits saved", "success");
      onClose();
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  const choosable = plans.filter((p) => p.isActive || p.id === shop.plan?.id);
  return (
    <Sheet open={open} onClose={onClose} title="Plan and limits">
      <form onSubmit={save} className="flex max-h-[72dvh] flex-col gap-4 overflow-y-auto pb-1">
        <Field label="Plan" hint={form.planId !== (shop.plan?.id ?? "") && form.planId ? "The plan's limits are filled in below. Change any of them for this shop only." : undefined}>
          {(id) => (
            <select
              id={id}
              value={form.planId}
              onChange={(e) => pickPlan(e.target.value)}
              className="h-12 w-full rounded-xl border border-line bg-card px-3 text-[15px] hover:border-line-strong focus:border-ink focus:outline-none"
            >
              <option value="">No plan</option>
              {choosable.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatINR(p.priceMonthly)}/mo{p.isActive ? "" : " (archived)"}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <Field label="Trial ends" optional="optional">
            {(id) => <Input id={id} type="date" value={form.trialEndsAt} onChange={(e) => setForm({ ...form, trialEndsAt: e.target.value })} />}
          </Field>
          <Field label="Paid until" optional="optional" hint="Recording a payment sets this.">
            {(id) => <Input id={id} type="date" value={form.paidUntil} onChange={(e) => setForm({ ...form, paidUntil: e.target.value })} />}
          </Field>
          <Field label="Live offers" hint="Empty: any number.">
            {(id) => <Input id={id} type="number" min={1} className="num" value={form.maxOffers} onChange={(e) => setForm({ ...form, maxOffers: e.target.value })} />}
          </Field>
          <Field label="Staff logins" hint="Empty: any number.">
            {(id) => <Input id={id} type="number" min={0} className="num" value={form.maxStaff} onChange={(e) => setForm({ ...form, maxStaff: e.target.value })} />}
          </Field>
        </div>
        {!form.trialEndsAt && !form.paidUntil ? <Notice>With no trial or paid-until date, the shop gets no renewal reminders and is never locked.</Notice> : null}
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          {(
            [
              ["rewardImagesAllowed", "Reward photos"],
              ["welcomeStampsAllowed", "Welcome stamps"],
              ["scratchAllowed", "Scratch cards"],
              ["menuAllowed", "Digital menu"],
              ["luckyDrawAllowed", "Lucky draws"],
              ["standeeProAllowed", "Premium standees"],
              ["waRewardAlertsAllowed", "WhatsApp reward alerts"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <p className="text-[15px] font-medium">{label}</p>
              <Switch checked={form[key]} onChange={(v) => setForm({ ...form, [key]: v })} label={label} />
            </div>
          ))}
          {form.waRewardAlertsAllowed ? (
            <Field label="Reward alerts per month" hint="Empty: no limit. OTP codes are never limited.">
              {(id) => <Input id={id} type="number" min={0} className="num" value={form.waMonthlyLimit} onChange={(e) => setForm({ ...form, waMonthlyLimit: e.target.value })} />}
            </Field>
          ) : null}
        </div>
        <fieldset className="border-t border-line pt-4">
          <legend className="text-sm font-medium">Card styles the owner can use</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {SKIN_LIST.map((meta) => {
              const on = form.allowedSkins.includes(meta.id);
              const always = meta.id === "classic";
              return (
                <label key={meta.id} className={cx("flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5", on ? "border-ink bg-paper" : "border-line hover:border-line-strong", always && "cursor-default")}>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    disabled={always}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        allowedSkins: e.target.checked
                          ? SKIN_LIST.map((m) => m.id).filter((id) => id === meta.id || f.allowedSkins.includes(id))
                          : f.allowedSkins.filter((id) => id !== meta.id),
                      }))
                    }
                  />
                  <span className="grid size-7 shrink-0 grid-cols-2 overflow-hidden rounded-lg border border-line" aria-hidden>
                    {meta.swatch.map((c, i) => (
                      <span key={i} style={{ background: c }} />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{meta.name}</span>
                    <span className="block text-xs text-stone">{always ? "Always included" : shop.customerSkin === meta.id ? "In use" : on ? "Unlocked" : "Locked"}</span>
                  </span>
                  <span className={cx("inline-flex size-5 shrink-0 items-center justify-center rounded-md border", on ? "border-ink bg-ink text-paper" : "border-line-strong")} aria-hidden>
                    {on ? <Check className="size-3.5" /> : <Lock className="size-3 text-muted" />}
                  </span>
                </label>
              );
            })}
          </div>
          {!form.allowedSkins.includes(shop.customerSkin) ? (
            <Notice tone="warn" className="mt-3">
              {SKINS[shop.customerSkin].name} is in use. Locking it puts this shop&apos;s customers back on Classic.
            </Notice>
          ) : null}
        </fieldset>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" loading={busy}>
          Save
        </Button>
      </form>
    </Sheet>
  );
}

// ─── Record a payment ────────────────────────────────────────────────────

function PaymentSheet({ open, onClose, shop, onSaved }: { open: boolean; onClose: () => void; shop: SuperShopRow; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [months, setMonths] = useState(1);
  const [form, setForm] = useState({ amount: "", method: "UPI" as (typeof PAYMENT_METHODS)[number], reference: "", paidAt: "", periodStart: "", periodEnd: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The new period starts the day after the current one ends (paid or trial), or today.
  const startFrom = useMemo(() => {
    const ends = [shop.paidUntil, shop.trialEndsAt].filter(Boolean).map((d) => new Date(d!).getTime());
    const after = ends.length ? Math.max(...ends) + 1000 : 0;
    return new Date(Math.max(Date.now(), after));
  }, [shop.paidUntil, shop.trialEndsAt]);

  const fill = useCallback(
    (m: number) => {
      const start = startFrom;
      const end = new Date(addMonths(start, m).getTime() - DAY);
      const plan = shop.plan;
      const amount = plan ? (m === 12 && plan.priceYearly != null ? plan.priceYearly : plan.priceMonthly * m) : 0;
      setMonths(m);
      setForm((f) => ({ ...f, amount: amount ? String(amount) : f.amount, periodStart: inputDate(start), periodEnd: inputDate(end) }));
    },
    [startFrom, shop.plan],
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm({ amount: "", method: "UPI", reference: "", paidAt: inputDate(new Date()), periodStart: "", periodEnd: "", note: "" });
    fill(1);
  }, [open, fill]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string; receiptNo: number }>(`/api/super/shops/${shop.id}/payments`, {
        body: { ...form, amount: Math.round(Number(form.amount)) },
      });
      toast(`Payment recorded. Receipt #${res.receiptNo}.`, "success");
      onClose();
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record the payment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Record payment · ${shop.name}`}>
      <form onSubmit={save} className="flex max-h-[72dvh] flex-col gap-4 overflow-y-auto pb-1">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Paying for</legend>
          <div className="grid grid-cols-4 gap-2">
            {[1, 3, 6, 12].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => fill(m)}
                aria-pressed={months === m}
                className={cx("h-11 rounded-xl border text-[15px] font-medium", months === m ? "border-ink bg-ink text-paper" : "border-line hover:border-line-strong")}
              >
                {m === 12 ? "1 year" : `${m} mo`}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <Field label="Amount received (₹)" hint={shop.plan ? `${shop.plan.name}: ${formatINR(shop.plan.priceMonthly)}/mo${shop.plan.priceYearly != null ? `, ${formatINR(shop.plan.priceYearly)}/yr` : ""}` : "No plan set"}>
            {(id) => <Input id={id} type="number" min={1} className="num" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />}
          </Field>
          <Field label="Date paid">
            {(id) => <Input id={id} type="date" value={form.paidAt} max={inputDate(new Date())} onChange={(e) => setForm({ ...form, paidAt: e.target.value })} required />}
          </Field>
          <Field label="Period from">
            {(id) => <Input id={id} type="date" value={form.periodStart} onChange={(e) => setForm({ ...form, periodStart: e.target.value })} required />}
          </Field>
          <Field label="Period to">
            {(id) => <Input id={id} type="date" value={form.periodEnd} min={form.periodStart} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} required />}
          </Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Paid by</legend>
          <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-4">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setForm({ ...form, method: m })}
                aria-pressed={form.method === m}
                className={cx("h-11 rounded-xl border text-sm font-medium", form.method === m ? "border-ink bg-ink text-paper" : "border-line hover:border-line-strong")}
              >
                {METHOD_LABEL[m]}
              </button>
            ))}
          </div>
        </fieldset>
        <Field label="Reference" optional="optional" hint="UPI transaction ID or cheque number.">
          {(id) => <Input id={id} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} maxLength={80} />}
        </Field>
        <Field label="Note" optional="optional" hint="Shown on the receipt.">
          {(id) => <Textarea id={id} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={500} />}
        </Field>
        <p className="text-sm text-stone">Paid-until moves to {form.periodEnd ? day(`${form.periodEnd}T12:00:00+05:30`) : "the end of the period"}.</p>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" loading={busy}>
          Record {form.amount ? formatINR(Number(form.amount)) : "payment"}
        </Button>
      </form>
    </Sheet>
  );
}

function VoidSheet({ payment, onClose, onSaved }: { payment: PaymentRow | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setReason("");
    setError(null);
  }, [payment]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!payment) return;
    setBusy(true);
    try {
      await api(`/api/super/payments/${payment.id}`, { method: "PATCH", body: { void: true, reason } });
      toast(`Receipt #${payment.receiptNo} cancelled`, "success");
      onClose();
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cancel");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={payment !== null} onClose={onClose} title={payment ? `Cancel receipt #${payment.receiptNo}` : "Cancel receipt"}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="text-[15px] text-stone">
          Use this for a payment recorded by mistake. The receipt stays, marked cancelled, and paid-until goes back to the latest payment that still counts.
        </p>
        <Field label="Reason">{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} maxLength={200} />}</Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" variant="decline" size="lg" loading={busy}>
          Cancel {payment ? formatINR(payment.amount) : ""} payment
        </Button>
      </form>
    </Sheet>
  );
}

// ─── Edit name and link ──────────────────────────────────────────────────

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, 60);
}

function EditSheet({ open, onClose, shop, appUrl, onSaved }: { open: boolean; onClose: () => void; shop: SuperShopRow; appUrl: string; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: shop.name, nameGu: shop.nameGu ?? "", slug: shop.slug, categoryId: shop.category?.id ?? "" });
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setForm({ name: shop.name, nameGu: shop.nameGu ?? "", slug: shop.slug, categoryId: shop.category?.id ?? "" });
      setError(null);
      api<{ categories: CategoryRow[] }>("/api/super/categories")
        .then((r) => setCategories(r.categories))
        .catch(() => undefined);
    }
  }, [open, shop]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/super/shops/${shop.id}`, { method: "PATCH", body: { name: form.name, nameGu: form.nameGu.trim() || null, slug: form.slug, categoryId: form.categoryId || undefined } });
      toast(`${form.name.trim()} saved`, "success");
      onClose();
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Edit ${shop.name}`}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Shop name">{(id) => <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />}</Field>
        <Field label="Shop name (Gujarati)" optional="optional">
          {(id) => <Input id={id} value={form.nameGu} onChange={(e) => setForm({ ...form, nameGu: e.target.value })} className="font-gu" />}
        </Field>
        <Field label="Customer link" hint={`${appUrl}/s/${form.slug || "your-shop"}`}>
          {(id) => <Input id={id} value={form.slug} onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })} required minLength={3} />}
        </Field>
        <Field label="Business category">
          {(id) => (
            <select
              id={id}
              required
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className="h-12 rounded-xl border border-line bg-card px-3 text-[15px] hover:border-line-strong focus:border-ink focus:outline-none"
            >
              <option value="">Choose a category</option>
              {categories
                .filter((c) => c.isActive || c.id === shop.category?.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.isActive ? "" : " (off)"}
                  </option>
                ))}
            </select>
          )}
        </Field>
        {form.slug !== shop.slug ? (
          <Notice tone="warn">Changing the link breaks QR codes and links already printed or shared for /s/{shop.slug}. The owner will need to print a new QR code.</Notice>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" loading={busy}>
          Save
        </Button>
      </form>
    </Sheet>
  );
}
