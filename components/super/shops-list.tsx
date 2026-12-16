"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, ChevronRight, Copy, ExternalLink, MessageCircle, Plus } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { downloadCsv, formatINR, STATUS_LABEL } from "@/lib/billing-shared";
import { formatPhone } from "@/lib/phone";
import type { SuperShopRow } from "@/lib/super-data";
import { Button, Field, Input, Notice, Sheet, cx, useToast } from "../ui";
import { CsvButton, PageHeader, Pill, SearchBox, Select, StatusPill, TD, TH, day, relative } from "./kit";
import type { PlanRow } from "./plans";
import { categoryIcon, type CategoryRow } from "@/lib/categories";

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, 60);
}

const STATUS_FILTERS: [string, string][] = [
  ["", "All shops"],
  ["live", "Live"],
  ["paused", "Paused"],
  ["paying", "Paid"],
  ["trial", "On trial"],
  ["late", "Overdue or grace"],
  ["risk", "At risk"],
  ["setup", "Setup not finished"],
  ["noplan", "No plan"],
];

function matchesStatus(s: SuperShopRow, f: string) {
  const st = s.subscription.status;
  switch (f) {
    case "live":
      return s.isActive;
    case "paused":
      return !s.isActive;
    case "paying":
      return st === "active" || st === "due_soon";
    case "trial":
      return st === "trial";
    case "late":
      return st === "grace" || st === "overdue";
    case "risk":
      return s.health.atRisk;
    case "setup":
      return s.setup.some((x) => !x.done);
    case "noplan":
      return !s.plan;
    default:
      return true;
  }
}

export function ShopsList({ appUrl }: { appUrl: string }) {
  const [shops, setShops] = useState<SuperShopRow[] | null>(null);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [plan, setPlan] = useState("");
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [wizard, setWizard] = useState<Partial<WizardForm> | null>(null);

  const load = useCallback(async () => {
    const [s, p, c] = await Promise.all([
      api<{ shops: SuperShopRow[] }>("/api/super/shops"),
      api<{ plans: PlanRow[] }>("/api/super/plans"),
      api<{ categories: CategoryRow[] }>("/api/super/categories"),
    ]);
    setShops(s.shops);
    setPlans(p.plans);
    setCategories(c.categories);
  }, []);

  useEffect(() => {
    load().catch(() => setShops([]));
    const params = new URLSearchParams(window.location.search);
    setStatus(params.get("status") ?? "");
    setCategory(params.get("category") ?? "");
    if (params.get("new")) {
      setWizard({
        name: params.get("name") ?? "",
        ownerName: params.get("owner") ?? "",
        ownerPhone: params.get("phone") ?? "",
        leadId: params.get("lead") ?? undefined,
      });
    }
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return (shops ?? []).filter(
      (s) =>
        matchesStatus(s, status) &&
        (!plan || (plan === "none" ? !s.plan : s.plan?.id === plan)) &&
        (!category || (category === "none" ? !s.category : s.category?.id === category)) &&
        (!q ||
          s.name.toLowerCase().includes(q) ||
          s.slug.includes(q) ||
          s.owner?.name.toLowerCase().includes(q) ||
          (digits.length >= 3 && s.owner?.phone.includes(digits))),
    );
  }, [shops, query, status, plan, category]);

  function exportCsv() {
    downloadCsv(`stampcraft-shops-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["Shop", "Category", "Link", "Owner", "Owner phone", "Live", "Plan", "Status", "Trial ends", "Paid until", "Customers", "Stamps 30d", "Rewards", "Last stamp", "At risk", "Setup done", "WhatsApp cost this month", "Created"],
      ...visible.map((s) => [
        s.name,
        s.category?.name ?? "",
        `${appUrl}/s/${s.slug}`,
        s.owner?.name,
        s.owner?.phone,
        s.isActive ? "yes" : "no",
        s.plan?.name ?? "",
        STATUS_LABEL[s.subscription.status],
        s.trialEndsAt?.slice(0, 10),
        s.paidUntil?.slice(0, 10),
        s.customers,
        s.stamps30d,
        s.rewardsRedeemed,
        s.health.lastStampAt?.slice(0, 10),
        s.health.reason ?? "",
        `${s.setup.filter((x) => x.done).length}/${s.setup.length}`,
        s.whatsapp.costThisMonth,
        s.createdAt.slice(0, 10),
      ]),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Shops"
        subtitle={shops ? `${shops.length} shop${shops.length === 1 ? "" : "s"}` : "Loading…"}
        actions={
          <Button onClick={() => setWizard({})}>
            <Plus className="size-4" aria-hidden />
            New shop
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Search shop, owner or number" label="Search shops" />
        <Select value={status} onChange={setStatus} label="Filter by status" options={STATUS_FILTERS} className="w-full min-[480px]:w-48" />
        <Select
          value={plan}
          onChange={setPlan}
          label="Filter by plan"
          options={[["", "Any plan"], ["none", "No plan"], ...plans.map((p) => [p.id, p.name] as [string, string])]}
          className="w-full min-[480px]:w-40"
        />
        <Select
          value={category}
          onChange={setCategory}
          label="Filter by category"
          options={[["", "Any category"], ["none", "No category"], ...categories.map((c) => [c.id, c.name] as [string, string])]}
          className="w-full min-[480px]:w-44"
        />
        <CsvButton onClick={exportCsv} disabled={!visible.length} />
      </div>

      {/* Phones: cards. Wider screens: a table. */}
      <ul className="flex flex-col gap-3 md:hidden">
        {shops === null ? <li className="py-10 text-center text-stone">Loading…</li> : null}
        {shops && !visible.length ? <li className="py-10 text-center text-stone">{shops.length ? "No shops match." : "No shops yet."}</li> : null}
        {visible.map((s) => (
          <li key={s.id}>
            <Link href={`/super-admin/shops/${s.id}`} className="block rounded-2xl border border-line bg-card p-4 hover:border-line-strong">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className={cx("truncate text-[16px] font-semibold", !s.isActive && "text-stone")}>{s.name}</p>
                  <p className="truncate text-sm text-stone">{s.owner ? `${s.owner.name} · ${formatPhone(s.owner.phone)}` : "No owner"}</p>
                </div>
                <ChevronRight className="mt-1 size-4 shrink-0 text-muted" aria-hidden />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {!s.isActive ? <Pill>Paused</Pill> : null}
                <CategoryPill category={s.category} />
                <StatusPill status={s.subscription.status} />
                {s.plan ? <Pill tone="info">{s.plan.name}</Pill> : null}
                {s.health.atRisk ? <Pill tone="bad">{s.health.reason}</Pill> : null}
              </div>
              <dl className="num mt-3 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-stone">Customers</dt>
                  <dd className="font-medium">{s.customers.toLocaleString("en-IN")}</dd>
                </div>
                <div>
                  <dt className="text-xs text-stone">Stamps 30d</dt>
                  <dd className="font-medium">{s.stamps30d.toLocaleString("en-IN")}</dd>
                </div>
                <div>
                  <dt className="text-xs text-stone">Setup</dt>
                  <dd className="font-medium">
                    {s.setup.filter((x) => x.done).length}/{s.setup.length}
                  </dd>
                </div>
              </dl>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-[var(--radius-ticket)] border border-line bg-card md:block">
        <table className="w-full min-w-[860px] border-collapse text-[15px]">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={TH}>Shop</th>
              <th scope="col" className={TH}>Plan</th>
              <th scope="col" className={cx(TH, "text-right")}>Customers</th>
              <th scope="col" className={cx(TH, "text-right")}>Stamps 30d</th>
              <th scope="col" className={TH}>Last stamp</th>
              <th scope="col" className={TH}>Setup</th>
              <th scope="col" className={TH}><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {shops === null ? (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-stone">Loading…</td>
              </tr>
            ) : !visible.length ? (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center text-stone">
                  {shops.length ? "No shops match these filters." : "No shops yet. Create the first one to hand an owner their login."}
                </td>
              </tr>
            ) : (
              visible.map((s) => {
                const done = s.setup.filter((x) => x.done).length;
                return (
                  <tr key={s.id} className={cx("border-b border-line last:border-0 hover:bg-black/[0.015]", !s.isActive && "text-stone")}>
                    <td className={TD}>
                      <Link href={`/super-admin/shops/${s.id}`} className="font-medium text-ink hover:underline">
                        {s.name}
                      </Link>
                      <p className="text-sm text-stone">{s.owner ? `${s.owner.name} · ${formatPhone(s.owner.phone)}` : "No owner"}</p>
                      <span className="mt-1 inline-block">
                        <CategoryPill category={s.category} />
                      </span>
                      {!s.isActive ? <span className="mt-1 inline-block"><Pill>Paused</Pill></span> : null}
                    </td>
                    <td className={TD}>
                      <div className="flex flex-col items-start gap-1">
                        <span className="text-sm">{s.plan?.name ?? <span className="text-muted">No plan</span>}</span>
                        <StatusPill status={s.subscription.status} />
                        {s.subscription.endsAt ? (
                          <span className="text-xs text-stone">
                            {s.subscription.status === "trial" ? "Trial to " : s.subscription.status === "overdue" || s.subscription.status === "grace" ? "Ended " : "Paid to "}
                            {day(s.subscription.endsAt)}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className={cx(TD, "num text-right")}>{s.customers.toLocaleString("en-IN")}</td>
                    <td className={cx(TD, "num text-right")}>
                      {s.stamps30d.toLocaleString("en-IN")}
                      {s.health.atRisk ? (
                        <p className="mt-1 flex items-center justify-end gap-1 text-xs text-decline">
                          <AlertTriangle className="size-3.5" aria-hidden />
                          {s.health.reason}
                        </p>
                      ) : null}
                    </td>
                    <td className={cx(TD, "text-sm text-stone")}>{relative(s.health.lastStampAt)}</td>
                    <td className={TD}>
                      <div className="flex items-center gap-2">
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-paper" aria-hidden>
                          <span className={cx("block h-full rounded-full", done === s.setup.length ? "bg-approve" : "bg-accent")} style={{ width: `${(done / Math.max(1, s.setup.length)) * 100}%` }} />
                        </span>
                        <span className="num text-sm text-stone">
                          {done}/{s.setup.length}
                        </span>
                      </div>
                    </td>
                    <td className={cx(TD, "text-right")}>
                      <Link
                        href={`/super-admin/shops/${s.id}`}
                        aria-label={`Open ${s.name}`}
                        className="inline-flex size-9 items-center justify-center rounded-full text-stone hover:bg-black/[0.04] hover:text-ink"
                      >
                        <ChevronRight className="size-4" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <NewShopWizard
        open={wizard !== null}
        initial={wizard ?? {}}
        plans={plans.filter((p) => p.isActive)}
        categories={categories.filter((c) => c.isActive)}
        appUrl={appUrl}
        onClose={() => setWizard(null)}
        onCreated={() => void load()}
      />
    </>
  );
}

// ─── Create-shop wizard ──────────────────────────────────────────────────

interface WizardForm {
  name: string;
  nameGu: string;
  slug: string;
  tagline: string;
  ownerName: string;
  ownerPhone: string;
  ownerPassword: string;
  planId: string;
  trialDays: string;
  categoryId: string;
  leadId?: string;
}

export function CategoryPill({ category }: { category: { name: string; icon: string | null } | null }) {
  if (!category) return <Pill tone="warn">No category</Pill>;
  const Icon = categoryIcon(category.icon);
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-black/[0.05] px-2 py-0.5 text-xs font-medium text-stone">
      <Icon className="size-3.5" aria-hidden />
      {category.name}
    </span>
  );
}

const EMPTY: WizardForm = { name: "", nameGu: "", slug: "", tagline: "", ownerName: "", ownerPhone: "", ownerPassword: "", planId: "", trialDays: "14", categoryId: "" };

function NewShopWizard({
  open,
  initial,
  plans,
  categories,
  appUrl,
  onClose,
  onCreated,
}: {
  open: boolean;
  initial: Partial<WizardForm>;
  plans: PlanRow[];
  categories: CategoryRow[];
  appUrl: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const toast = useToast();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<WizardForm>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; slug: string; password: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ ...EMPTY, ...initial, slug: initial.name ? slugify(initial.name) : "" });
    setStep(0);
    setSlugTouched(false);
    setError(null);
    setCreated(null);
    setCopied(false);
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (patch: Partial<WizardForm>) => setForm((f) => ({ ...f, ...patch }));
  const plan = plans.find((p) => p.id === form.planId);
  const loginUrl = `${appUrl || (typeof window !== "undefined" ? window.location.origin : "")}/login`;

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string; slug: string; ownerPassword: string | null }>("/api/super/shops", {
        body: {
          name: form.name,
          nameGu: form.nameGu,
          slug: form.slug,
          tagline: form.tagline,
          ownerName: form.ownerName,
          ownerPhone: form.ownerPhone,
          ownerPassword: form.ownerPassword,
          planId: form.planId || null,
          categoryId: form.categoryId,
          trialDays: Number(form.trialDays) || 0,
          leadId: form.leadId,
        },
      });
      setCreated({ id: res.id, slug: res.slug, password: res.ownerPassword });
      setStep(2);
      toast(`${form.name.trim()} created`, "success");
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the shop");
      // Most errors are about the shop or owner details.
      if (err instanceof ApiError && err.code !== "NOT_FOUND") setStep(0);
    } finally {
      setBusy(false);
    }
  }

  const steps = ["Shop and owner", "Plan", "Share login"];
  const welcome = `Hello ${form.ownerName.trim()}, your StampCraft dashboard for ${form.name.trim()} is ready.\n\nSign in: ${loginUrl}\nMobile number: ${form.ownerPhone.replace(/\D/g, "").slice(-10)}\n\nI'll send your temporary password separately.`;

  return (
    <Sheet open={open} onClose={onClose} title={step === 2 ? "Shop created" : "New shop"}>
      <ol className="mb-5 flex items-center gap-2" aria-label="Steps">
        {steps.map((label, i) => (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-2" aria-current={i === step ? "step" : undefined}>
            <span
              className={cx(
                "num inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                i < step ? "bg-approve text-white" : i === step ? "bg-ink text-paper" : "bg-paper text-stone",
              )}
            >
              {i < step ? <Check className="size-3.5" aria-hidden /> : i + 1}
            </span>
            <span className={cx("truncate text-sm", i === step ? "font-medium" : "text-stone")}>{label}</span>
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            setStep(1);
          }}
          className="flex max-h-[62dvh] flex-col gap-4 overflow-y-auto pb-1"
        >
          {form.leadId ? <Notice>From a lead. It will be marked as won.</Notice> : null}
          <Field label="Shop name">
            {(id) => (
              <Input id={id} value={form.name} onChange={(e) => set({ name: e.target.value, slug: slugTouched ? form.slug : slugify(e.target.value) })} required minLength={2} />
            )}
          </Field>
          <Field label="Shop name (Gujarati)" optional="optional">
            {(id) => <Input id={id} value={form.nameGu} onChange={(e) => set({ nameGu: e.target.value })} className="font-gu" />}
          </Field>
          <Field label="Customer link" hint={`${appUrl}/s/${form.slug || "your-shop"}`}>
            {(id) => (
              <Input
                id={id}
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set({ slug: slugify(e.target.value) });
                }}
                required
                minLength={3}
              />
            )}
          </Field>
          <Field label="Business category">
            {(id) => (
              <select
                id={id}
                required
                value={form.categoryId}
                onChange={(e) => set({ categoryId: e.target.value })}
                className="h-12 rounded-xl border border-line bg-card px-3 text-[15px] hover:border-line-strong focus:border-ink focus:outline-none"
              >
                <option value="">Choose a category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Tagline" optional="optional">
            {(id) => <Input id={id} value={form.tagline} onChange={(e) => set({ tagline: e.target.value })} />}
          </Field>
          <p className="border-t border-line pt-4 text-sm font-medium">Owner login</p>
          <Field label="Owner name">{(id) => <Input id={id} value={form.ownerName} onChange={(e) => set({ ownerName: e.target.value })} required minLength={2} />}</Field>
          <Field label="Owner mobile number">
            {(id) => <Input id={id} value={form.ownerPhone} onChange={(e) => set({ ownerPhone: e.target.value })} inputMode="tel" className="num" required />}
          </Field>
          <Field label="Temporary password" optional="optional" hint="Leave empty to generate one, shown once after the shop is created.">
            {(id) => (
              <Input id={id} type="password" autoComplete="new-password" value={form.ownerPassword} onChange={(e) => set({ ownerPassword: e.target.value })} minLength={8} />
            )}
          </Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" size="lg">
            Next: plan
          </Button>
        </form>
      ) : step === 1 ? (
        <div className="flex max-h-[62dvh] flex-col gap-4 overflow-y-auto pb-1">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Plan</legend>
            {[{ id: "", name: "No plan for now", priceMonthly: 0, detail: "Everything unlocked, no renewal reminders. Set a plan later." }, ...plans].map((p) => {
              const on = form.planId === p.id;
              const detail = "detail" in p ? p.detail : planSummary(p as PlanRow);
              return (
                <label
                  key={p.id || "none"}
                  className={cx("flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3", on ? "border-ink bg-paper" : "border-line hover:border-line-strong")}
                >
                  <input type="radio" name="plan" className="mt-1 accent-[var(--c-ink)]" checked={on} onChange={() => set({ planId: p.id })} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">{p.name}</span>
                      {p.id ? <span className="num text-sm text-stone">{formatINR(p.priceMonthly)}/mo</span> : null}
                    </span>
                    <span className="block text-sm text-stone">{detail}</span>
                  </span>
                </label>
              );
            })}
            {plans.length === 0 ? (
              <p className="text-sm text-stone">
                No plans yet. <Link href="/super-admin/plans" className="font-medium text-ink underline underline-offset-4">Create plans</Link> to set prices and features.
              </p>
            ) : null}
          </fieldset>
          <Field label="Free trial" hint={Number(form.trialDays) ? `Payment due after ${form.trialDays} days.` : "No trial: record the first payment on the shop's page."}>
            {(id) => (
              <select
                id={id}
                value={form.trialDays}
                onChange={(e) => set({ trialDays: e.target.value })}
                className="h-12 w-full rounded-xl border border-line bg-card px-3 text-[15px] hover:border-line-strong focus:border-ink focus:outline-none"
              >
                {[["0", "No trial"], ["7", "7 days"], ["14", "14 days"], ["30", "30 days"], ["60", "60 days"]].map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {!form.planId && Number(form.trialDays) ? (
            <Notice tone="warn">Without a plan, the shop keeps everything unlocked after the trial. Pick a plan to set limits.</Notice>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" onClick={() => setStep(0)} className="shrink-0">
              <ArrowLeft className="size-4" aria-hidden />
              Back
            </Button>
            <Button size="lg" block loading={busy} onClick={() => void create()}>
              Create {form.name.trim() || "shop"}
              {plan ? ` on ${plan.name}` : ""}
            </Button>
          </div>
        </div>
      ) : created ? (
        <div className="flex flex-col gap-4">
          <Notice tone="success">
            {form.name.trim()} is ready. Send {form.ownerName.trim()} their login.
          </Notice>
          {created.password ? (
            <div>
              <p className="mb-1.5 text-sm font-medium">Temporary password, shown once</p>
              <div className="flex items-center gap-2 rounded-xl border border-line bg-paper px-4 py-3">
                <code className="num min-w-0 flex-1 select-all break-all text-lg font-semibold tracking-wide" aria-label="Temporary password">
                  {created.password}
                </code>
                <Button
                  variant="secondary"
                  className="shrink-0"
                  onClick={() => void navigator.clipboard?.writeText(created.password!).then(() => setCopied(true)).catch(() => undefined)}
                >
                  <Copy className="size-4" aria-hidden />
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>
          ) : null}
          <a
            href={`https://wa.me/91${form.ownerPhone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(welcome)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-approve px-5 font-medium text-white hover:brightness-95"
          >
            <MessageCircle className="size-4" aria-hidden />
            Send login link on WhatsApp
          </a>
          <p className="text-sm text-stone">The message has the sign-in link and number. Send the password separately.</p>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={`/s/${created.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line font-medium hover:border-line-strong"
            >
              <ExternalLink className="size-4" aria-hidden />
              Customer page
            </a>
            <Button size="lg" onClick={() => router.push(`/super-admin/shops/${created.id}`)}>
              Open shop
            </Button>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}

export function planSummary(p: Pick<PlanRow, "maxOffers" | "maxStaff" | "allowedSkins" | "rewardAlerts" | "waMonthlyLimit" | "rewardImages">) {
  return [
    p.maxOffers == null ? "any offers" : `${p.maxOffers} offer${p.maxOffers === 1 ? "" : "s"}`,
    p.maxStaff == null ? "any staff" : `${p.maxStaff} staff`,
    `${p.allowedSkins.length} style${p.allowedSkins.length === 1 ? "" : "s"}`,
    p.rewardAlerts ? (p.waMonthlyLimit == null ? "reward alerts" : `${p.waMonthlyLimit} alerts/mo`) : "no alerts",
    p.rewardImages ? "reward photos" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
