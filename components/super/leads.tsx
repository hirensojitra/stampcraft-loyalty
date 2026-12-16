"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MessageCircle, Phone, Plus, Store, Trash2 } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { downloadCsv } from "@/lib/billing-shared";
import { formatPhone } from "@/lib/phone";
import { Button, Field, Input, Notice, Sheet, Textarea, cx, useToast } from "../ui";
import { CsvButton, PageHeader, Pill, SearchBox, day, inputDate, relative } from "./kit";

type Status = "NEW" | "CONTACTED" | "DEMO" | "WON" | "LOST";
interface Lead {
  id: string;
  name: string;
  shopName: string;
  city: string | null;
  phone: string | null;
  status: Status;
  followUpAt: string | null;
  note: string | null;
  source: string;
  shopId: string | null;
  createdAt: string;
}

const STAGES: { key: Status; label: string; tone: "info" | "warn" | "good" | "bad" | "neutral" }[] = [
  { key: "NEW", label: "New", tone: "info" },
  { key: "CONTACTED", label: "Contacted", tone: "neutral" },
  { key: "DEMO", label: "Demo", tone: "warn" },
  { key: "WON", label: "Won", tone: "good" },
  { key: "LOST", label: "Lost", tone: "bad" },
];
const STAGE = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<Status, (typeof STAGES)[number]>;

export function Leads() {
  const toast = useToast();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [tab, setTab] = useState<Status | "OPEN" | "">("OPEN");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Lead | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => setLeads((await api<{ leads: Lead[] }>("/api/super/leads")).leads), []);
  useEffect(() => {
    load().catch(() => setLeads([]));
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { OPEN: 0 };
    for (const l of leads ?? []) {
      c[l.status] = (c[l.status] ?? 0) + 1;
      if (l.status !== "WON" && l.status !== "LOST") c.OPEN!++;
    }
    return c;
  }, [leads]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (leads ?? []).filter(
      (l) =>
        (tab === "" || (tab === "OPEN" ? l.status !== "WON" && l.status !== "LOST" : l.status === tab)) &&
        (!q || l.name.toLowerCase().includes(q) || l.shopName.toLowerCase().includes(q) || (l.city ?? "").toLowerCase().includes(q) || (l.phone ?? "").includes(q)),
    );
  }, [leads, tab, query]);

  async function update(lead: Lead, patch: Partial<Pick<Lead, "status" | "note">> & { followUpAt?: string | null }) {
    try {
      await api(`/api/super/leads/${lead.id}`, { method: "PATCH", body: patch });
      await load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not update", "error");
    }
  }

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="Enquiries from the website and ones you add yourself."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            Add lead
          </Button>
        }
      />
      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Lead stage">
        {([["OPEN", "Open"], ...STAGES.map((s) => [s.key, s.label]), ["", "All"]] as [Status | "OPEN" | "", string][]).map(([key, label]) => (
          <button
            key={key || "all"}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cx("inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium", tab === key ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-line-strong")}
          >
            {label}
            <span className={cx("num text-xs", tab === key ? "text-paper/70" : "text-stone")}>{key === "" ? (leads?.length ?? 0) : (counts[key] ?? 0)}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Search name, shop, city or number" label="Search leads" />
        <CsvButton
          disabled={!visible.length}
          onClick={() =>
            downloadCsv(`stampcraft-leads-${new Date().toISOString().slice(0, 10)}.csv`, [
              ["Received", "Name", "Shop", "City", "Phone", "Stage", "Follow up", "Note", "Source"],
              ...visible.map((l) => [l.createdAt.slice(0, 10), l.name, l.shopName, l.city, l.phone, STAGE[l.status].label, l.followUpAt?.slice(0, 10), l.note, l.source]),
            ])
          }
        />
      </div>

      {leads === null ? <p className="py-10 text-center text-stone">Loading…</p> : null}
      {leads && !visible.length ? (
        <p className="rounded-[var(--radius-ticket)] border border-dashed border-line-strong bg-card px-6 py-12 text-center text-stone">
          {leads.length ? "No leads here." : "No leads yet. Enquiries from the website's contact form appear here."}
        </p>
      ) : null}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((l) => {
          const due = l.followUpAt && l.status !== "WON" && l.status !== "LOST" && new Date(l.followUpAt).getTime() < Date.now() + 24 * 3600 * 1000;
          return (
            <li key={l.id} className="flex flex-col rounded-2xl border border-line bg-card p-4">
              <button type="button" onClick={() => setOpen(l)} className="text-left">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-[16px] font-semibold">{l.shopName}</p>
                  <Pill tone={STAGE[l.status].tone}>{STAGE[l.status].label}</Pill>
                </div>
                <p className="mt-0.5 text-sm text-stone">
                  {l.name}
                  {l.city ? ` · ${l.city}` : ""}
                </p>
                {l.note ? <p className="mt-2 line-clamp-2 text-sm">{l.note}</p> : null}
                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-stone">
                  {relative(l.createdAt)} · {l.source === "landing" ? "website" : "added by hand"}
                  {l.followUpAt && l.status !== "WON" && l.status !== "LOST" ? <Pill tone={due ? "warn" : "neutral"}>Follow up {day(l.followUpAt)}</Pill> : null}
                </p>
              </button>
              {l.phone ? (
                <div className="mt-3 flex gap-2">
                  <a href={`tel:+91${l.phone}`} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium hover:border-line-strong">
                    <Phone className="size-4" aria-hidden />
                    <span className="num">{formatPhone(l.phone)}</span>
                  </a>
                  <a
                    href={`https://wa.me/91${l.phone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`WhatsApp ${l.name}`}
                    className="inline-flex size-10 items-center justify-center rounded-xl bg-approve text-white hover:brightness-95"
                  >
                    <MessageCircle className="size-4" aria-hidden />
                  </a>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <LeadSheet lead={open} onClose={() => setOpen(null)} onUpdate={update} onDeleted={load} />
      <AddLeadSheet open={adding} onClose={() => setAdding(false)} onSaved={load} />
    </>
  );
}

function LeadSheet({
  lead,
  onClose,
  onUpdate,
  onDeleted,
}: {
  lead: Lead | null;
  onClose: () => void;
  onUpdate: (lead: Lead, patch: Partial<Pick<Lead, "status" | "note">> & { followUpAt?: string | null }) => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [status, setStatus] = useState<Status>("NEW");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (lead) {
      setNote(lead.note ?? "");
      setFollowUp(inputDate(lead.followUpAt));
      setStatus(lead.status);
    }
  }, [lead]);

  async function save() {
    if (!lead) return;
    setBusy(true);
    await onUpdate(lead, { status, note: note.trim() || null, followUpAt: followUp || null });
    setBusy(false);
    toast("Lead saved", "success");
    onClose();
  }

  async function remove() {
    if (!lead || !window.confirm(`Delete the lead for ${lead.shopName}? This can't be undone.`)) return;
    await api(`/api/super/leads/${lead.id}`, { method: "DELETE" }).catch(() => undefined);
    onClose();
    await onDeleted();
  }

  const createHref = lead
    ? `/super-admin/shops?new=1&lead=${encodeURIComponent(lead.id)}&name=${encodeURIComponent(lead.shopName)}&owner=${encodeURIComponent(lead.name)}&phone=${encodeURIComponent(lead.phone ?? "")}`
    : "#";

  return (
    <Sheet open={lead !== null} onClose={onClose} title={lead?.shopName ?? "Lead"}>
      {lead ? (
        <div className="flex max-h-[72dvh] flex-col gap-4 overflow-y-auto pb-1">
          <p className="text-[15px] text-stone">
            {lead.name}
            {lead.city ? ` · ${lead.city}` : ""}
            {lead.phone ? ` · ${formatPhone(lead.phone)}` : ""} · received {day(lead.createdAt)}
          </p>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Stage</legend>
            <div className="grid grid-cols-3 gap-2 min-[460px]:grid-cols-5">
              {STAGES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={status === s.key}
                  onClick={() => setStatus(s.key)}
                  className={cx("h-10 rounded-xl border text-sm font-medium", status === s.key ? "border-ink bg-ink text-paper" : "border-line hover:border-line-strong")}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </fieldset>
          <Field label="Follow up on" optional="optional">
            {(id) => <Input id={id} type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />}
          </Field>
          <Field label="Notes" optional="optional">
            {(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />}
          </Field>
          <Button size="lg" loading={busy} onClick={() => void save()}>
            Save
          </Button>
          {lead.shopId ? (
            <Link href={`/super-admin/shops/${lead.shopId}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line font-medium hover:border-line-strong">
              <Store className="size-4" aria-hidden />
              Open their shop
            </Link>
          ) : (
            <Link href={createHref} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line font-medium hover:border-line-strong">
              <Store className="size-4" aria-hidden />
              Create their shop
            </Link>
          )}
          <button type="button" onClick={() => void remove()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium text-decline hover:bg-decline-soft">
            <Trash2 className="size-4" aria-hidden />
            Delete lead
          </button>
        </div>
      ) : null}
    </Sheet>
  );
}

function AddLeadSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({ name: "", shopName: "", city: "", phone: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setForm({ name: "", shopName: "", city: "", phone: "", note: "" });
      setError(null);
    }
  }, [open]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/super/leads", { body: { ...form, phone: form.phone.replace(/\D/g, "").slice(-10) } });
      onClose();
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add the lead");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add lead">
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Shop name">{(id) => <Input id={id} value={form.shopName} onChange={(e) => setForm({ ...form, shopName: e.target.value })} required minLength={2} />}</Field>
        <Field label="Contact name">{(id) => <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />}</Field>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <Field label="City" optional="optional">{(id) => <Input id={id} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />}</Field>
          <Field label="Mobile number" optional="optional">
            {(id) => <Input id={id} inputMode="tel" className="num" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />}
          </Field>
        </div>
        <Field label="Notes" optional="optional">{(id) => <Textarea id={id} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />}</Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" loading={busy}>
          Add lead
        </Button>
      </form>
    </Sheet>
  );
}
