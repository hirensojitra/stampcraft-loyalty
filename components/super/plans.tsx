"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, Check, Lock, Pencil, Plus, RotateCcw, X } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatINR } from "@/lib/billing-shared";
import { SKINS, SKIN_LIST, type SkinId } from "@/lib/skins";
import { Button, Field, Input, Notice, Sheet, Switch, cx, useToast } from "../ui";
import { PageHeader, Pill } from "./kit";

export interface PlanRow {
  id: string;
  name: string;
  priceMonthly: number;
  priceYearly: number | null;
  allowedSkins: SkinId[];
  rewardAlerts: boolean;
  waMonthlyLimit: number | null;
  maxStaff: number | null;
  maxOffers: number | null;
  rewardImages: boolean;
  welcomeStamps: boolean;
  scratchCard: boolean;
  digitalMenu: boolean;
  luckyDraw: boolean;
  standeePro: boolean;
  isActive: boolean;
  sortOrder: number;
  shops: number;
}

interface PlanForm {
  name: string;
  priceMonthly: string;
  priceYearly: string;
  allowedSkins: SkinId[];
  rewardAlerts: boolean;
  waMonthlyLimit: string;
  maxStaff: string;
  maxOffers: string;
  rewardImages: boolean;
  welcomeStamps: boolean;
  scratchCard: boolean;
  digitalMenu: boolean;
  luckyDraw: boolean;
  standeePro: boolean;
  sortOrder: string;
}

const EMPTY: PlanForm = {
  name: "",
  priceMonthly: "",
  priceYearly: "",
  allowedSkins: ["classic"],
  rewardAlerts: true,
  waMonthlyLimit: "",
  maxStaff: "",
  maxOffers: "",
  rewardImages: true,
  welcomeStamps: true,
  scratchCard: true,
  digitalMenu: true,
  luckyDraw: true,
  standeePro: false,
  sortOrder: "0",
};

const num = (v: string) => (v.trim() === "" ? null : Math.round(Number(v)));

export function Plans() {
  const toast = useToast();
  const [plans, setPlans] = useState<PlanRow[] | null>(null);
  const [editing, setEditing] = useState<PlanRow | "new" | null>(null);
  const [form, setForm] = useState<PlanForm>(EMPTY);
  const [applyToShops, setApplyToShops] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setPlans((await api<{ plans: PlanRow[] }>("/api/super/plans")).plans), []);
  useEffect(() => {
    load().catch(() => setPlans([]));
  }, [load]);

  function open(plan: PlanRow | "new") {
    setEditing(plan);
    setError(null);
    setApplyToShops(true);
    setForm(
      plan === "new"
        ? EMPTY
        : {
            name: plan.name,
            priceMonthly: String(plan.priceMonthly),
            priceYearly: plan.priceYearly == null ? "" : String(plan.priceYearly),
            allowedSkins: plan.allowedSkins,
            rewardAlerts: plan.rewardAlerts,
            waMonthlyLimit: plan.waMonthlyLimit == null ? "" : String(plan.waMonthlyLimit),
            maxStaff: plan.maxStaff == null ? "" : String(plan.maxStaff),
            maxOffers: plan.maxOffers == null ? "" : String(plan.maxOffers),
            rewardImages: plan.rewardImages,
            welcomeStamps: plan.welcomeStamps,
            scratchCard: plan.scratchCard,
            digitalMenu: plan.digitalMenu,
            luckyDraw: plan.luckyDraw,
            standeePro: plan.standeePro,
            sortOrder: String(plan.sortOrder),
          },
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError(null);
    const body = {
      name: form.name,
      priceMonthly: num(form.priceMonthly) ?? 0,
      priceYearly: num(form.priceYearly),
      allowedSkins: form.allowedSkins,
      rewardAlerts: form.rewardAlerts,
      waMonthlyLimit: form.rewardAlerts ? num(form.waMonthlyLimit) : null,
      maxStaff: num(form.maxStaff),
      maxOffers: num(form.maxOffers),
      rewardImages: form.rewardImages,
      welcomeStamps: form.welcomeStamps,
      scratchCard: form.scratchCard,
      digitalMenu: form.digitalMenu,
      luckyDraw: form.luckyDraw,
      standeePro: form.standeePro,
      sortOrder: num(form.sortOrder) ?? 0,
    };
    try {
      if (editing === "new") {
        await api("/api/super/plans", { body });
        toast(`${form.name.trim()} created`, "success");
      } else {
        const res = await api<{ applied: number }>(`/api/super/plans/${editing.id}`, {
          method: "PATCH",
          body: { ...body, applyToShops: editing.shops > 0 && applyToShops },
        });
        toast(res.applied ? `Saved and applied to ${res.applied} shop${res.applied === 1 ? "" : "s"}` : `${form.name.trim()} saved`, "success");
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function setActive(plan: PlanRow, isActive: boolean) {
    try {
      await api(`/api/super/plans/${plan.id}`, { method: "PATCH", body: { isActive } });
      toast(isActive ? `${plan.name} restored` : `${plan.name} archived. Shops on it keep it.`, "success");
      await load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not update", "error");
    }
  }

  const active = (plans ?? []).filter((p) => p.isActive);
  const archived = (plans ?? []).filter((p) => !p.isActive);

  return (
    <>
      <PageHeader
        title="Plans"
        subtitle="Prices and what each plan includes. Applying a plan to a shop sets its limits; you can still change a single shop afterwards."
        actions={
          <Button onClick={() => open("new")}>
            <Plus className="size-4" aria-hidden />
            New plan
          </Button>
        }
      />
      {plans === null ? <p className="py-10 text-center text-stone">Loading…</p> : null}
      {plans && !plans.length ? (
        <div className="rounded-[var(--radius-ticket)] border border-dashed border-line-strong bg-card px-6 py-12 text-center">
          <p className="text-[17px] font-medium">No plans yet</p>
          <p className="mx-auto mt-1 max-w-md text-stone">Create your plans with their prices and features. Then put each shop on a plan from its page.</p>
          <Button className="mt-5" onClick={() => open("new")}>
            <Plus className="size-4" aria-hidden />
            Create the first plan
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {active.map((p) => (
          <PlanCard key={p.id} plan={p} onEdit={() => open(p)} onArchive={() => void setActive(p, false)} />
        ))}
      </div>

      {archived.length ? (
        <>
          <h2 className="mb-3 mt-10 text-[16px] font-semibold text-stone">Archived</h2>
          <div className="grid grid-cols-1 gap-4 opacity-75 md:grid-cols-2 xl:grid-cols-3">
            {archived.map((p) => (
              <PlanCard key={p.id} plan={p} onEdit={() => open(p)} onRestore={() => void setActive(p, true)} />
            ))}
          </div>
        </>
      ) : null}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "New plan" : editing ? `Edit ${editing.name}` : "Plan"}>
        <form onSubmit={save} className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
          <Field label="Plan name">{(id) => <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={40} />}</Field>
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <Field label="Monthly price (₹)">
              {(id) => <Input id={id} type="number" min={0} className="num" value={form.priceMonthly} onChange={(e) => setForm({ ...form, priceMonthly: e.target.value })} required />}
            </Field>
            <Field label="Yearly price (₹)" optional="optional" hint="For a year paid at once.">
              {(id) => <Input id={id} type="number" min={0} className="num" value={form.priceYearly} onChange={(e) => setForm({ ...form, priceYearly: e.target.value })} />}
            </Field>
            <Field label="Live offers" hint="Empty: any number.">
              {(id) => <Input id={id} type="number" min={1} className="num" value={form.maxOffers} onChange={(e) => setForm({ ...form, maxOffers: e.target.value })} />}
            </Field>
            <Field label="Staff logins" hint="Empty: any number.">
              {(id) => <Input id={id} type="number" min={0} className="num" value={form.maxStaff} onChange={(e) => setForm({ ...form, maxStaff: e.target.value })} />}
            </Field>
          </div>

          <div className="flex flex-col gap-3 border-t border-line pt-4">
            {(
              [
                ["rewardImages", "Reward photos", "Owners can add a photo to each reward."],
                ["welcomeStamps", "Welcome stamps", "Owners can give new customers free stamps."],
                ["scratchCard", "Scratch cards", "Customers win prizes on scratch cards after a visit."],
                ["digitalMenu", "Digital menu", "Owners can show their menu on the customer page."],
                ["luckyDraw", "Lucky draws", "Bills earn numbered tickets for a few days; one ticket wins the prize."],
                ["standeePro", "Premium standees", "More QR standee designs and sizes (A6, A3, square, sticker)."],
                ["rewardAlerts", "WhatsApp reward alerts", "Customers get a WhatsApp message when a reward unlocks."],
              ] as const
            ).map(([key, label, hint]) => (
              <div key={key} className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[15px] font-medium">{label}</p>
                  <p className="text-sm text-stone">{hint}</p>
                </div>
                <Switch checked={form[key]} onChange={(v) => setForm({ ...form, [key]: v })} label={label} />
              </div>
            ))}
            {form.rewardAlerts ? (
              <Field label="Reward alerts per month" hint="Empty: no limit.">
                {(id) => <Input id={id} type="number" min={0} className="num" value={form.waMonthlyLimit} onChange={(e) => setForm({ ...form, waMonthlyLimit: e.target.value })} />}
              </Field>
            ) : null}
          </div>

          <fieldset className="border-t border-line pt-4">
            <legend className="text-sm font-medium">Card styles</legend>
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
                    <span className="min-w-0 flex-1 text-sm font-medium">{meta.name}</span>
                    <span className={cx("inline-flex size-5 shrink-0 items-center justify-center rounded-md border", on ? "border-ink bg-ink text-paper" : "border-line-strong")} aria-hidden>
                      {on ? <Check className="size-3.5" /> : <Lock className="size-3 text-muted" />}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Field label="Order" hint="Lower comes first in lists.">
            {(id) => <Input id={id} type="number" min={0} className="num" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />}
          </Field>

          {editing && editing !== "new" && editing.shops > 0 ? (
            <label className="flex items-start gap-3 rounded-xl border border-line bg-paper px-4 py-3">
              <input type="checkbox" className="mt-1 size-4 accent-[var(--c-ink)]" checked={applyToShops} onChange={(e) => setApplyToShops(e.target.checked)} />
              <span className="text-sm">
                <span className="block font-medium text-ink">
                  Apply the changes to the {editing.shops} shop{editing.shops === 1 ? "" : "s"} on this plan
                </span>
                <span className="text-stone">Replaces any limits you changed on those shops. Prices only matter for new payments.</span>
              </span>
            </label>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" size="lg" loading={busy}>
            {editing === "new" ? "Create plan" : "Save plan"}
          </Button>
        </form>
      </Sheet>
    </>
  );
}

function PlanCard({ plan, onEdit, onArchive, onRestore }: { plan: PlanRow; onEdit: () => void; onArchive?: () => void; onRestore?: () => void }) {
  const features: [string, boolean][] = [
    [plan.maxOffers == null ? "Any number of offers" : `${plan.maxOffers} live offer${plan.maxOffers === 1 ? "" : "s"}`, true],
    [plan.maxStaff == null ? "Any number of staff" : plan.maxStaff === 0 ? "No staff logins" : `${plan.maxStaff} staff login${plan.maxStaff === 1 ? "" : "s"}`, plan.maxStaff !== 0],
    [`Card styles: ${plan.allowedSkins.map((s) => SKINS[s].name).join(", ")}`, true],
    [plan.rewardAlerts ? (plan.waMonthlyLimit == null ? "WhatsApp reward alerts" : `${plan.waMonthlyLimit} WhatsApp alerts a month`) : "WhatsApp reward alerts", plan.rewardAlerts],
    ["Reward photos", plan.rewardImages],
    ["Welcome stamps", plan.welcomeStamps],
    ["Scratch cards", plan.scratchCard],
    ["Digital menu", plan.digitalMenu],
    ["Lucky draws", plan.luckyDraw],
    ["Premium standees", plan.standeePro],
  ];
  return (
    <article className="flex flex-col rounded-[var(--radius-ticket)] border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-[18px] font-semibold">{plan.name}</h2>
          <p className="mt-1">
            <span className="num text-[26px] font-semibold tracking-tight">{formatINR(plan.priceMonthly)}</span>
            <span className="text-stone"> /month</span>
          </p>
          {plan.priceYearly != null ? (
            <p className="num text-sm text-stone">
              {formatINR(plan.priceYearly)} /year
              {plan.priceMonthly > 0 && plan.priceYearly < plan.priceMonthly * 12
                ? ` · saves ${Math.round((1 - plan.priceYearly / (plan.priceMonthly * 12)) * 100)}%`
                : ""}
            </p>
          ) : null}
        </div>
        <Pill tone={plan.shops ? "info" : "neutral"}>
          {plan.shops} shop{plan.shops === 1 ? "" : "s"}
        </Pill>
      </div>
      <ul className="mt-4 flex flex-1 flex-col gap-1.5 text-[15px]">
        {features.map(([label, on]) => (
          <li key={label} className={cx("flex items-start gap-2", !on && "text-muted")}>
            {on ? <Check className="mt-0.5 size-4 shrink-0 text-approve" aria-hidden /> : <X className="mt-0.5 size-4 shrink-0" aria-hidden />}
            <span className={cx(!on && "line-through decoration-1")}>{label}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex gap-2">
        <Button variant="secondary" onClick={onEdit} className="flex-1">
          <Pencil className="size-4" aria-hidden />
          Edit
        </Button>
        {onArchive ? (
          <Button variant="ghost" onClick={onArchive} aria-label={`Archive ${plan.name}`}>
            <Archive className="size-4" aria-hidden />
            Archive
          </Button>
        ) : null}
        {onRestore ? (
          <Button variant="ghost" onClick={onRestore}>
            <RotateCcw className="size-4" aria-hidden />
            Restore
          </Button>
        ) : null}
      </div>
    </article>
  );
}
