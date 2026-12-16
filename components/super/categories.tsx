"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowRightLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { CATEGORY_ICONS, categoryIcon, slugify, type CategoryRow } from "@/lib/categories";
import { Button, Field, Input, Notice, Sheet, Switch, cx, useToast } from "../ui";
import { PageHeader, Pill, SearchBox } from "./kit";

interface Form {
  name: string;
  nameGu: string;
  slug: string;
  icon: string;
}

const EMPTY: Form = { name: "", nameGu: "", slug: "", icon: "store" };

export function Categories() {
  const toast = useToast();
  const [rows, setRows] = useState<CategoryRow[] | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<CategoryRow | "new" | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [moving, setMoving] = useState<CategoryRow | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setRows((await api<{ categories: CategoryRow[] }>("/api/super/categories")).categories), []);
  useEffect(() => {
    load().catch(() => setRows([]));
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter((c) => !q || c.name.toLowerCase().includes(q) || (c.nameGu ?? "").includes(q) || c.slug.includes(q));
  }, [rows, query]);

  function open(c: CategoryRow | "new") {
    setEditing(c);
    setError(null);
    setSlugTouched(c !== "new");
    setForm(c === "new" ? EMPTY : { name: c.name, nameGu: c.nameGu ?? "", slug: c.slug, icon: c.icon ?? "store" });
  }

  async function run(fn: () => Promise<unknown>, done: string) {
    try {
      await fn();
      toast(done, "success");
      await load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not save", "error");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError(null);
    const body = { name: form.name, nameGu: form.nameGu || null, slug: form.slug || slugify(form.name), icon: form.icon };
    try {
      if (editing === "new") await api("/api/super/categories", { body });
      else await api(`/api/super/categories/${editing.id}`, { method: "PATCH", body });
      toast(`${form.name.trim()} saved`, "success");
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function moveShops(e: React.FormEvent) {
    e.preventDefault();
    if (!moving || !moveTo) return;
    setBusy(true);
    try {
      const res = await api<{ moved: number }>(`/api/super/categories/${moving.id}`, { method: "PATCH", body: { moveShopsTo: moveTo } });
      toast(`Moved ${res.moved} shop${res.moved === 1 ? "" : "s"}`, "success");
      setMoving(null);
      await load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not move", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Business categories"
        subtitle="Group shops by business type. Every new shop needs a category."
        actions={
          <Button onClick={() => open("new")}>
            <Plus className="size-4" aria-hidden />
            New category
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchBox value={query} onChange={setQuery} placeholder="Search categories" label="Search categories" />
      </div>

      {rows === null ? <p className="py-10 text-center text-stone">Loading…</p> : null}
      {rows && !visible.length ? <p className="py-10 text-center text-stone">{rows.length ? "No category matches." : "No categories yet."}</p> : null}

      <ul className="flex flex-col gap-2">
        {visible.map((c, i) => {
          const Icon = categoryIcon(c.icon);
          return (
            <li key={c.id} className={cx("flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3", !c.isActive && "opacity-70")}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent">
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate font-medium">
                  {c.name}
                  {c.nameGu ? <span className="font-gu ml-2 font-normal text-stone">{c.nameGu}</span> : null}
                </p>
                <p className="truncate text-sm text-stone">
                  /{c.slug} · <span className="num">{c.shops}</span> shop{c.shops === 1 ? "" : "s"}
                </p>
              </div>
              {!c.isActive ? <Pill>Off</Pill> : null}
              <div className="flex items-center gap-1">
                <Switch
                  checked={c.isActive}
                  label={`${c.name} in use`}
                  onChange={(v) => void run(() => api(`/api/super/categories/${c.id}`, { method: "PATCH", body: { isActive: v } }), v ? `${c.name} turned on` : `${c.name} turned off`)}
                />
                {!query ? (
                  <>
                    <Button variant="ghost" className="px-2.5" disabled={i === 0} aria-label={`Move ${c.name} up`} onClick={() => void run(() => api(`/api/super/categories/${c.id}`, { method: "PATCH", body: { move: "up" } }), "Order saved")}>
                      <ArrowUp className="size-4" aria-hidden />
                    </Button>
                    <Button variant="ghost" className="px-2.5" disabled={i === visible.length - 1} aria-label={`Move ${c.name} down`} onClick={() => void run(() => api(`/api/super/categories/${c.id}`, { method: "PATCH", body: { move: "down" } }), "Order saved")}>
                      <ArrowDown className="size-4" aria-hidden />
                    </Button>
                  </>
                ) : null}
                <Button variant="ghost" className="px-2.5" aria-label={`Edit ${c.name}`} onClick={() => open(c)}>
                  <Pencil className="size-4" aria-hidden />
                </Button>
                {c.shops > 0 ? (
                  <Button variant="ghost" className="px-2.5" aria-label={`Move shops out of ${c.name}`} onClick={() => { setMoving(c); setMoveTo(""); }}>
                    <ArrowRightLeft className="size-4" aria-hidden />
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    className="px-2.5 text-decline"
                    aria-label={`Delete ${c.name}`}
                    onClick={() => {
                      if (window.confirm(`Delete ${c.name}? No shops use it.`)) void run(() => api(`/api/super/categories/${c.id}`, { method: "DELETE" }), `${c.name} deleted`);
                    }}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "New category" : editing ? `Edit ${editing.name}` : "Category"}>
        <form onSubmit={save} className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
          <Field label="Name">
            {(id) => (
              <Input
                id={id}
                value={form.name}
                required
                minLength={2}
                maxLength={40}
                onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugTouched ? form.slug : slugify(e.target.value) })}
              />
            )}
          </Field>
          <Field label="Name in Gujarati" optional="optional">
            {(id) => <Input id={id} className="font-gu" value={form.nameGu} maxLength={40} onChange={(e) => setForm({ ...form, nameGu: e.target.value })} />}
          </Field>
          <Field label="Link name" hint="Lowercase letters, numbers and hyphens.">
            {(id) => (
              <Input
                id={id}
                value={form.slug}
                maxLength={40}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm({ ...form, slug: e.target.value });
                }}
              />
            )}
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Icon</legend>
            <div className="grid grid-cols-4 gap-2 min-[420px]:grid-cols-7">
              {Object.entries(CATEGORY_ICONS).map(([key, { label, Icon }]) => (
                <label
                  key={key}
                  title={label}
                  className={cx(
                    "flex h-12 cursor-pointer items-center justify-center rounded-xl border",
                    form.icon === key ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-line-strong",
                  )}
                >
                  <input type="radio" name="icon" value={key} checked={form.icon === key} onChange={() => setForm({ ...form, icon: key })} className="sr-only" aria-label={label} />
                  <Icon className="size-5" aria-hidden />
                </label>
              ))}
            </div>
          </fieldset>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" size="lg" loading={busy}>
            {editing === "new" ? "Add category" : "Save"}
          </Button>
        </form>
      </Sheet>

      <Sheet open={moving !== null} onClose={() => setMoving(null)} title={moving ? `Move shops out of ${moving.name}` : "Move shops"}>
        <form onSubmit={moveShops} className="flex flex-col gap-4">
          <p className="text-[15px] text-stone">
            All {moving?.shops} shop{moving?.shops === 1 ? "" : "s"} in {moving?.name} move to the category you choose. Then you can delete {moving?.name}.
          </p>
          <Field label="Move to">
            {(id) => (
              <select id={id} required value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className="h-12 rounded-xl border border-line bg-card px-3 text-[15px]">
                <option value="">Choose a category</option>
                {(rows ?? [])
                  .filter((c) => c.id !== moving?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.isActive ? "" : " (off)"}
                    </option>
                  ))}
              </select>
            )}
          </Field>
          <Button type="submit" size="lg" loading={busy} disabled={!moveTo}>
            Move shops
          </Button>
        </form>
      </Sheet>
    </>
  );
}
