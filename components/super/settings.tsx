"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, Megaphone, Trash2 } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { Button, Field, Input, Notice, Switch, Textarea, cx, useToast } from "../ui";
import { PageHeader, Panel, Pill, day } from "./kit";

interface Settings {
  graceDays: number;
  renewalNoticeDays: number;
  lockAfterGrace: boolean;
  waCostOtp: number;
  waCostReward: number;
}

interface Announcement {
  id: string;
  title: string;
  body: string | null;
  tone: "info" | "warn";
  endsAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export function SettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState({ graceDays: "", renewalNoticeDays: "", lockAfterGrace: true, waCostOtp: "", waCostReward: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ settings: Settings }>("/api/super/settings")
      .then(({ settings: s }) => {
        setSettings(s);
        setForm({
          graceDays: String(s.graceDays),
          renewalNoticeDays: String(s.renewalNoticeDays),
          lockAfterGrace: s.lockAfterGrace,
          waCostOtp: String(s.waCostOtp),
          waCostReward: String(s.waCostReward),
        });
      })
      .catch(() => setError("Could not load the settings"));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ settings: Settings }>("/api/super/settings", {
        method: "PATCH",
        body: {
          graceDays: Math.round(Number(form.graceDays) || 0),
          renewalNoticeDays: Math.round(Number(form.renewalNoticeDays) || 0),
          lockAfterGrace: form.lockAfterGrace,
          waCostOtp: Number(form.waCostOtp) || 0,
          waCostReward: Number(form.waCostReward) || 0,
        },
      });
      setSettings(res.settings);
      toast("Settings saved", "success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Settings and notices" subtitle="Renewal rules, WhatsApp prices and notices for shop owners." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Billing and WhatsApp">
          <form onSubmit={save} className="flex flex-col gap-4 px-5 py-5">
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <Field label="Renewal reminder" hint="Days before the paid date when owners see a reminder.">
                {(id) => (
                  <Input id={id} type="number" min={0} max={60} className="num" value={form.renewalNoticeDays} onChange={(e) => setForm({ ...form, renewalNoticeDays: e.target.value })} required disabled={!settings} />
                )}
              </Field>
              <Field label="Grace period (days)" hint="After the paid date, before settings lock.">
                {(id) => <Input id={id} type="number" min={0} max={90} className="num" value={form.graceDays} onChange={(e) => setForm({ ...form, graceDays: e.target.value })} required disabled={!settings} />}
              </Field>
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[15px] font-medium">Lock settings after the grace period</p>
                <p className="text-sm text-stone">
                  Owners can&apos;t change offers, card style, profile or staff until they renew. The counter, undo and customers&apos; cards keep working.
                </p>
              </div>
              <Switch checked={form.lockAfterGrace} onChange={(v) => setForm({ ...form, lockAfterGrace: v })} label="Lock settings after the grace period" />
            </div>
            <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 min-[420px]:grid-cols-2">
              <Field label="Cost per OTP message (₹)" hint="Meta's price for authentication messages.">
                {(id) => <Input id={id} type="number" min={0} step="0.0001" className="num" value={form.waCostOtp} onChange={(e) => setForm({ ...form, waCostOtp: e.target.value })} disabled={!settings} />}
              </Field>
              <Field label="Cost per reward alert (₹)" hint="Meta's price for utility messages.">
                {(id) => <Input id={id} type="number" min={0} step="0.0001" className="num" value={form.waCostReward} onChange={(e) => setForm({ ...form, waCostReward: e.target.value })} disabled={!settings} />}
              </Field>
            </div>
            <p className="text-sm text-stone">Costs count real messages only, not test mode. Check current prices in your Meta business account.</p>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Button type="submit" size="lg" loading={busy} disabled={!settings}>
              Save settings
            </Button>
          </form>
        </Panel>
        <Announcements />
      </div>
    </>
  );
}

function Announcements() {
  const toast = useToast();
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [form, setForm] = useState({ title: "", body: "", tone: "info" as "info" | "warn", endsAt: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setItems((await api<{ announcements: Announcement[] }>("/api/super/announcements")).announcements), []);
  useEffect(() => {
    load().catch(() => setItems([]));
  }, [load]);

  async function post(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/super/announcements", { body: { title: form.title, body: form.body || null, tone: form.tone, endsAt: form.endsAt || null } });
      setForm({ title: "", body: "", tone: "info", endsAt: "" });
      toast("Posted to every owner's dashboard", "success");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not post");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(a: Announcement) {
    await api(`/api/super/announcements/${a.id}`, { method: "PATCH", body: { isActive: !a.isActive } }).catch(() => undefined);
    await load();
  }

  async function remove(a: Announcement) {
    if (!window.confirm(`Delete "${a.title}"?`)) return;
    await api(`/api/super/announcements/${a.id}`, { method: "DELETE" }).catch(() => undefined);
    await load();
  }

  const now = Date.now();
  return (
    <Panel title="Notices for owners">
      <form onSubmit={post} className="flex flex-col gap-4 border-b border-line px-5 py-5">
        <p className="text-sm text-stone">Shown at the top of every owner&apos;s dashboard (in English) until it ends or they dismiss it.</p>
        <Field label="Title">{(id) => <Input id={id} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} maxLength={120} />}</Field>
        <Field label="Details" optional="optional">{(id) => <Textarea id={id} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} maxLength={600} />}</Field>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Kind</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["info", "News"],
                  ["warn", "Important"],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={form.tone === v}
                  onClick={() => setForm({ ...form, tone: v })}
                  className={cx("h-12 rounded-xl border text-sm font-medium", form.tone === v ? "border-ink bg-ink text-paper" : "border-line hover:border-line-strong")}
                >
                  {l}
                </button>
              ))}
            </div>
          </fieldset>
          <Field label="Show until" optional="optional">
            {(id) => <Input id={id} type="date" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />}
          </Field>
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" loading={busy}>
          <Megaphone className="size-4" aria-hidden />
          Post notice
        </Button>
      </form>
      {items && items.length ? (
        <ul className="divide-y divide-line">
          {items.map((a) => {
            const ended = a.endsAt && new Date(a.endsAt).getTime() < now;
            const showing = a.isActive && !ended;
            return (
              <li key={a.id} className="flex items-start gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {a.title}
                    <Pill tone={showing ? "good" : "neutral"}>{showing ? "Showing" : ended ? "Ended" : "Hidden"}</Pill>
                    {a.tone === "warn" ? <Pill tone="warn">Important</Pill> : null}
                  </p>
                  {a.body ? <p className="mt-0.5 line-clamp-2 text-sm text-stone">{a.body}</p> : null}
                  <p className="mt-0.5 text-xs text-stone">
                    Posted {day(a.createdAt)}
                    {a.endsAt ? ` · until ${day(a.endsAt)}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggle(a)}
                  aria-label={a.isActive ? `Hide ${a.title}` : `Show ${a.title}`}
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-stone hover:bg-black/[0.04] hover:text-ink"
                >
                  {a.isActive ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
                <button
                  type="button"
                  onClick={() => void remove(a)}
                  aria-label={`Delete ${a.title}`}
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-decline-soft hover:text-decline"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-5 py-4 text-sm text-stone">{items ? "No notices yet." : "Loading…"}</p>
      )}
    </Panel>
  );
}
