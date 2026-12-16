"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, KeyRound, Pencil, Plus, Search } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import type { RoleName } from "@/lib/types";
import { Button, Field, Input, Notice, Sheet, Switch, cx, useToast } from "../ui";

export interface ShopOption {
  id: string;
  name: string;
}

interface Person {
  id: string;
  name: string;
  phone: string;
  role: RoleName;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  shop: { id: string; name: string; slug: string } | null;
}

const ROLE_LABEL: Record<RoleName, string> = { SUPER_ADMIN: "Super admin", SHOP_OWNER: "Owner", STAFF: "Staff" };
const SELECT = "h-12 rounded-xl border border-line bg-card px-3 text-[15px] disabled:text-muted";

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

function lastSignIn(iso: string | null): string {
  if (!iso) return "Never";
  const at = new Date(iso);
  const days = Math.floor((Date.now() - at.getTime()) / 86_400_000);
  const time = at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  if (days < 1 && at.getDate() === new Date().getDate()) return `Today, ${time}`;
  if (days < 2) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return at.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** A generated password, shown once with a copy button. */
export function OneTimePassword({ name, password, onDone }: { name: string; password: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Notice tone="success">Temporary password for {name}. Share it privately: it won&apos;t be shown again.</Notice>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-paper px-4 py-3">
        <code className="num min-w-0 flex-1 select-all break-all text-lg font-semibold tracking-wide" aria-label="Temporary password">
          {password}
        </code>
        <Button
          variant="secondary"
          className="shrink-0"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(password)
              .then(() => setCopied(true))
              .catch(() => undefined);
          }}
        >
          <Copy className="size-4" aria-hidden />
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="text-sm text-stone">They sign in with their mobile number and this password. You can set a new one here any time.</p>
      <Button size="lg" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}

type PersonForm = { name: string; phone: string; role: RoleName; shopId: string; isActive: boolean };

function PersonFields({
  form,
  setForm,
  shops,
  self,
}: {
  form: PersonForm;
  setForm: (patch: Partial<PersonForm>) => void;
  shops: ShopOption[];
  self: boolean;
}) {
  return (
    <>
      <Field label="Name">{(id) => <Input id={id} value={form.name} onChange={(e) => setForm({ name: e.target.value })} required minLength={2} />}</Field>
      <Field label="Mobile number" hint="Used to sign in.">
        {(id) => (
          <Input id={id} className="num" inputMode="tel" value={form.phone} onChange={(e) => setForm({ phone: e.target.value })} required />
        )}
      </Field>
      <Field label="Role" hint={self ? "You can't change your own role." : undefined}>
        {(id) => (
          <select id={id} className={cx(SELECT, "w-full")} value={form.role} disabled={self} onChange={(e) => setForm({ role: e.target.value as RoleName })}>
            <option value="SHOP_OWNER">Owner: runs one shop</option>
            <option value="STAFF">Staff: accepts requests at the counter</option>
            <option value="SUPER_ADMIN">Super admin: manages every shop</option>
          </select>
        )}
      </Field>
      {form.role !== "SUPER_ADMIN" ? (
        <Field label="Shop">
          {(id) => (
            <select id={id} className={cx(SELECT, "w-full")} value={form.shopId} onChange={(e) => setForm({ shopId: e.target.value })} required>
              <option value="" disabled>
                Choose a shop
              </option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : null}
    </>
  );
}

/** Super admin: everyone who can sign in to a dashboard. */
export function People({
  shops,
  currentUserId,
  shopFilter,
  onShopFilter,
}: {
  shops: ShopOption[];
  currentUserId: string;
  shopFilter: string;
  onShopFilter: (shopId: string) => void;
}) {
  const toast = useToast();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<"" | RoleName>("");

  // Add
  const [adding, setAdding] = useState(false);
  const [addForm, setAddForm] = useState<PersonForm>({ name: "", phone: "", role: "SHOP_OWNER", shopId: "", isActive: true });
  const [addPassword, setAddPassword] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; password: string } | null>(null);

  // Edit
  const [editing, setEditing] = useState<Person | null>(null);
  const [editForm, setEditForm] = useState<PersonForm | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [pwBusy, setPwBusy] = useState<"generate" | "set" | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [reset, setReset] = useState<{ name: string; password: string } | null>(null);

  const load = useCallback(async () => {
    setPeople((await api<{ users: Person[] }>("/api/super/users")).users);
  }, []);

  useEffect(() => {
    load().catch(() => setPeople([]));
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return (people ?? []).filter(
      (p) =>
        (!role || p.role === role) &&
        (!shopFilter || p.shop?.id === shopFilter) &&
        (!q || p.name.toLowerCase().includes(q) || (digits.length > 0 && p.phone.includes(digits))),
    );
  }, [people, query, role, shopFilter]);

  function openAdd() {
    setAddForm({ name: "", phone: "", role: "SHOP_OWNER", shopId: shopFilter || shops[0]?.id || "", isActive: true });
    setAddPassword("");
    setAddError(null);
    setCreated(null);
    setAdding(true);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setAddBusy(true);
    setAddError(null);
    try {
      const res = await api<{ id: string; password: string | null }>("/api/super/users", {
        body: {
          name: addForm.name,
          phone: addForm.phone,
          role: addForm.role,
          shopId: addForm.role === "SUPER_ADMIN" ? null : addForm.shopId,
          password: addPassword,
        },
      });
      await load();
      if (res.password) {
        setCreated({ name: addForm.name.trim(), password: res.password });
      } else {
        toast(`${addForm.name.trim()} added`, "success");
        setAdding(false);
      }
    } catch (err) {
      setAddError(message(err, "Could not add this person"));
    } finally {
      setAddBusy(false);
    }
  }

  function openEdit(person: Person) {
    setEditing(person);
    setEditForm({ name: person.name, phone: person.phone, role: person.role, shopId: person.shop?.id ?? "", isActive: person.isActive });
    setEditError(null);
    setNewPassword("");
    setPwError(null);
    setReset(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editForm) return;
    setEditBusy(true);
    setEditError(null);
    try {
      await api(`/api/super/users/${editing.id}`, {
        method: "PATCH",
        body: {
          name: editForm.name,
          phone: editForm.phone,
          role: editForm.role,
          shopId: editForm.role === "SUPER_ADMIN" ? null : editForm.shopId,
          isActive: editForm.isActive,
        },
      });
      toast(`${editForm.name.trim()} saved`, "success");
      setEditing(null);
      await load();
    } catch (err) {
      setEditError(message(err, "Could not save"));
    } finally {
      setEditBusy(false);
    }
  }

  async function setPassword(mode: "generate" | "set") {
    if (!editing) return;
    setPwBusy(mode);
    setPwError(null);
    try {
      const res = await api<{ password: string | null }>(`/api/super/users/${editing.id}/password`, {
        body: { password: mode === "set" ? newPassword : "" },
      });
      setNewPassword("");
      if (res.password) setReset({ name: editing.name, password: res.password });
      else toast(`New password set for ${editing.name}`, "success");
    } catch (err) {
      setPwError(message(err, "Could not set the password"));
    } finally {
      setPwBusy(null);
    }
  }

  const self = editing?.id === currentUserId;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">People</h1>
        <Button onClick={openAdd}>
          <Plus className="size-4" aria-hidden />
          Add person
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or number" aria-label="Search people" className="pl-10" />
        </div>
        <select aria-label="Role" className={cx(SELECT, "w-full sm:w-48")} value={role} onChange={(e) => setRole(e.target.value as "" | RoleName)}>
          <option value="">All roles</option>
          <option value="SUPER_ADMIN">Super admins</option>
          <option value="SHOP_OWNER">Owners</option>
          <option value="STAFF">Staff</option>
        </select>
        <select aria-label="Shop" className={cx(SELECT, "w-full sm:w-48")} value={shopFilter} onChange={(e) => onShopFilter(e.target.value)}>
          <option value="">All shops</option>
          {shops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <ul className="mt-4 flex flex-col gap-2 md:hidden">
        {people === null ? <li className="py-10 text-center text-stone">Loading…</li> : null}
        {people && !visible.length ? <li className="py-10 text-center text-stone">No one matches.</li> : null}
        {visible.map((p) => (
          <li key={p.id} className={cx("flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3", !p.isActive && "text-stone")}>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">
                {p.name}
                {p.id === currentUserId ? <span className="ml-2 rounded-full bg-black/[0.05] px-2 py-0.5 text-xs font-medium text-stone">You</span> : null}
              </p>
              <p className="num truncate text-sm text-stone">
                {formatPhone(p.phone)} · {ROLE_LABEL[p.role]}
              </p>
              <p className="truncate text-sm text-stone">
                {p.shop?.name ?? "All shops"} · {p.isActive ? lastSignIn(p.lastLoginAt) : "Disabled"}
              </p>
            </div>
            <Button variant="ghost" className="shrink-0 px-3" onClick={() => openEdit(p)} aria-label={`Edit ${p.name}`}>
              <Pencil className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ul>

      <div className="mt-4 hidden overflow-x-auto rounded-[var(--radius-ticket)] border border-line bg-card md:block">
        <table className="w-full min-w-[760px] border-collapse text-left text-[15px]">
          <thead>
            <tr className="border-b border-line text-sm text-stone">
              <th scope="col" className="px-5 py-3 font-medium">Person</th>
              <th scope="col" className="px-5 py-3 font-medium">Role</th>
              <th scope="col" className="px-5 py-3 font-medium">Shop</th>
              <th scope="col" className="px-5 py-3 font-medium">Last sign-in</th>
              <th scope="col" className="px-5 py-3 font-medium">Status</th>
              <th scope="col" className="px-5 py-3">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {people === null ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-stone">
                  Loading…
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-stone">
                  No one matches.
                </td>
              </tr>
            ) : (
              visible.map((p) => (
                <tr key={p.id} className={cx("border-b border-line last:border-0", !p.isActive && "text-stone")}>
                  <td className="px-5 py-3">
                    <p className="font-medium text-ink">
                      {p.name}
                      {p.id === currentUserId ? <span className="ml-2 rounded-full bg-black/[0.05] px-2 py-0.5 text-xs font-medium text-stone">You</span> : null}
                    </p>
                    <p className="num text-sm text-stone">{formatPhone(p.phone)}</p>
                  </td>
                  <td className="px-5 py-3">{ROLE_LABEL[p.role]}</td>
                  <td className="px-5 py-3">{p.shop?.name ?? <span className="text-muted">All shops</span>}</td>
                  <td className="px-5 py-3 text-sm">{lastSignIn(p.lastLoginAt)}</td>
                  <td className="px-5 py-3">
                    <span
                      className={cx(
                        "rounded-full px-2 py-0.5 text-xs font-semibold",
                        p.isActive ? "bg-approve-soft text-approve" : "bg-black/[0.05] text-stone",
                      )}
                    >
                      {p.isActive ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button variant="ghost" className="px-3" onClick={() => openEdit(p)} aria-label={`Edit ${p.name}`}>
                      <Pencil className="size-4" aria-hidden />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title={created ? "Login created" : "Add person"}>
        {created ? (
          <OneTimePassword name={created.name} password={created.password} onDone={() => setAdding(false)} />
        ) : (
          <form onSubmit={add} className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
            <PersonFields form={addForm} setForm={(patch) => setAddForm((f) => ({ ...f, ...patch }))} shops={shops} self={false} />
            <Field label="Password" optional="optional" hint="Leave empty to generate a temporary password. At least 8 characters if you type one.">
              {(id) => (
                <Input id={id} type="password" autoComplete="new-password" value={addPassword} onChange={(e) => setAddPassword(e.target.value)} minLength={8} />
              )}
            </Field>
            {addError ? <Notice tone="error">{addError}</Notice> : null}
            <Button type="submit" size="lg" loading={addBusy}>
              Add person
            </Button>
          </form>
        )}
      </Sheet>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={reset ? "New password" : editing ? `Edit ${editing.name}` : "Edit"}>
        {reset ? (
          <OneTimePassword
            name={reset.name}
            password={reset.password}
            onDone={() => {
              setReset(null);
              setEditing(null);
            }}
          />
        ) : editing && editForm ? (
          <div className="flex max-h-[70dvh] flex-col gap-6 overflow-y-auto pb-1">
            <form onSubmit={save} className="flex flex-col gap-4">
              <PersonFields form={editForm} setForm={(patch) => setEditForm((f) => (f ? { ...f, ...patch } : f))} shops={shops} self={self} />
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[15px] font-medium">Can sign in</p>
                  <p className="mt-0.5 text-sm text-stone">
                    {self ? "You can't disable yourself." : "Off signs them out everywhere and blocks sign-in."}
                  </p>
                </div>
                <Switch checked={editForm.isActive} onChange={(v) => setEditForm((f) => (f ? { ...f, isActive: v } : f))} label="Can sign in" disabled={self} />
              </div>
              {editError ? <Notice tone="error">{editError}</Notice> : null}
              <Button type="submit" size="lg" loading={editBusy}>
                Save
              </Button>
            </form>

            <div className="flex flex-col gap-3 border-t border-line pt-5">
              <p className="flex items-center gap-2 text-[15px] font-medium">
                <KeyRound className="size-4" aria-hidden />
                Password
              </p>
              <p className="text-sm text-stone">
                A new password {self ? "signs you out on your other devices" : "signs them out everywhere"} and clears failed sign-in attempts.
              </p>
              <Button variant="secondary" loading={pwBusy === "generate"} disabled={Boolean(pwBusy)} onClick={() => void setPassword("generate")}>
                Generate a new password
              </Button>
              <div className="flex gap-2">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Or type one (8+ characters)"
                  aria-label="New password"
                />
                <Button
                  variant="secondary"
                  className="shrink-0"
                  loading={pwBusy === "set"}
                  disabled={Boolean(pwBusy) || newPassword.length < 8}
                  onClick={() => void setPassword("set")}
                >
                  Set
                </Button>
              </div>
              {pwError ? <Notice tone="error">{pwError}</Notice> : null}
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
