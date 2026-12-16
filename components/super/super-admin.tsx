"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, Lock, LogOut, MessageCircle, Palette, Pencil, Plus, Settings2, Users } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { SKINS, SKIN_LIST, type SkinId } from "@/lib/skins";
import { formatPhone } from "@/lib/phone";
import { Button, Field, Input, Notice, Sheet, Switch, cx, useToast } from "../ui";
import { OneTimePassword, People } from "./people";
import { WhatsAppSettings } from "./whatsapp-settings";

interface ShopRow {
  id: string;
  slug: string;
  name: string;
  nameGu: string | null;
  isActive: boolean;
  allowedSkins: SkinId[];
  customerSkin: SkinId;
  createdAt: string;
  owner: { name: string; phone: string } | null;
  customers: number;
  offers: number;
  stamps30d: number;
  rewardsRedeemed: number;
  whatsapp: {
    rewardAlertsAllowed: boolean;
    rewardAlertsEnabled: boolean;
    monthlyLimit: number | null;
    otpThisMonth: number;
    rewardThisMonth: number;
  };
}

const EMPTY = { name: "", nameGu: "", slug: "", tagline: "", ownerName: "", ownerPhone: "", ownerPassword: "" };

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, 60);
}

export function SuperAdmin({ adminId, adminName, appUrl }: { adminId: string; adminName: string; appUrl: string }) {
  const toast = useToast();
  const [shops, setShops] = useState<ShopRow[] | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"shops" | "people" | "whatsapp">("shops");
  const [peopleShop, setPeopleShop] = useState("");
  const [createdOwner, setCreatedOwner] = useState<{ name: string; password: string } | null>(null);
  const [editShop, setEditShop] = useState<ShopRow | null>(null);
  const [editForm, setEditForm] = useState<{ name: string; nameGu: string; slug: string; allowedSkins: SkinId[] }>({
    name: "",
    nameGu: "",
    slug: "",
    allowedSkins: ["classic"],
  });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [waShop, setWaShop] = useState<ShopRow | null>(null);
  const [waAllowed, setWaAllowed] = useState(true);
  const [waLimit, setWaLimit] = useState("");
  const [waSaving, setWaSaving] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<{ shops: ShopRow[] }>("/api/super/shops");
    setShops(res.shops);
  }, []);

  useEffect(() => {
    load().catch(() => setShops([]));
  }, [load]);

  async function toggle(shop: ShopRow, isActive: boolean) {
    setShops((list) => list?.map((s) => (s.id === shop.id ? { ...s, isActive } : s)) ?? list);
    try {
      await api(`/api/super/shops/${shop.id}`, { method: "PATCH", body: { isActive } });
      toast(isActive ? `${shop.name} is live` : `${shop.name} paused`, "success");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not update the shop", "error");
      void load();
    }
  }

  function openWhatsApp(shop: ShopRow) {
    setWaShop(shop);
    setWaAllowed(shop.whatsapp.rewardAlertsAllowed);
    setWaLimit(shop.whatsapp.monthlyLimit == null ? "" : String(shop.whatsapp.monthlyLimit));
    setWaError(null);
  }

  async function saveWhatsApp(e: React.FormEvent) {
    e.preventDefault();
    if (!waShop) return;
    setWaSaving(true);
    setWaError(null);
    try {
      await api(`/api/super/shops/${waShop.id}`, {
        method: "PATCH",
        body: { waRewardAlertsAllowed: waAllowed, waMonthlyLimit: waLimit.trim() === "" ? null : Math.round(Number(waLimit)) },
      });
      toast(`WhatsApp settings saved for ${waShop.name}`, "success");
      setWaShop(null);
      await load();
    } catch (err) {
      setWaError(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setWaSaving(false);
    }
  }

  function openEdit(shop: ShopRow) {
    setEditShop(shop);
    setEditForm({ name: shop.name, nameGu: shop.nameGu ?? "", slug: shop.slug, allowedSkins: shop.allowedSkins });
    setEditError(null);
  }

  async function saveShop(e: React.FormEvent) {
    e.preventDefault();
    if (!editShop) return;
    setEditSaving(true);
    setEditError(null);
    try {
      await api(`/api/super/shops/${editShop.id}`, {
        method: "PATCH",
        body: { name: editForm.name, nameGu: editForm.nameGu.trim() || null, slug: editForm.slug, allowedSkins: editForm.allowedSkins },
      });
      toast(`${editForm.name.trim()} saved`, "success");
      setEditShop(null);
      await load();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : "Could not save");
    } finally {
      setEditSaving(false);
    }
  }

  function openPeople(shopId: string) {
    setPeopleShop(shopId);
    setView("people");
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ ownerPassword: string | null }>("/api/super/shops", { body: form });
      toast(`${form.name} created`, "success");
      if (res.ownerPassword) setCreatedOwner({ name: form.ownerName.trim(), password: res.ownerPassword });
      else setOpen(false);
      setForm(EMPTY);
      setSlugTouched(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the shop");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.href = "/login";
  }

  const totals = (shops ?? []).reduce(
    (acc, s) => ({
      shops: acc.shops + 1,
      active: acc.active + (s.isActive ? 1 : 0),
      customers: acc.customers + s.customers,
      stamps: acc.stamps + s.stamps30d,
    }),
    { shops: 0, active: 0, customers: 0, stamps: 0 },
  );

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <div className="flex-1">
            <p className="text-[17px] font-semibold">StampCraft tenants</p>
            <p className="text-xs text-stone">{adminName}</p>
          </div>
          <nav aria-label="Super admin" className="flex gap-1 rounded-full border border-line bg-card p-1">
            {(
              [
                ["shops", "Shops"],
                ["people", "People"],
                ["whatsapp", "WhatsApp"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  if (key === "people") setPeopleShop("");
                  setView(key);
                }}
                aria-current={view === key ? "page" : undefined}
                className={cx(
                  "h-9 rounded-full px-4 text-sm font-medium transition-colors",
                  view === key ? "bg-ink text-white" : "text-stone hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label="Sign out"
            className="inline-flex size-11 items-center justify-center rounded-full text-stone hover:bg-black/[0.04] hover:text-ink"
          >
            <LogOut className="size-5" aria-hidden />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {view === "whatsapp" ? (
          <WhatsAppSettings />
        ) : view === "people" ? (
          <People
            shops={(shops ?? []).map((s) => ({ id: s.id, name: s.name }))}
            currentUserId={adminId}
            shopFilter={peopleShop}
            onShopFilter={setPeopleShop}
          />
        ) : (
        <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Shops</h1>
          <Button
            onClick={() => {
              setCreatedOwner(null);
              setError(null);
              setOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            New shop
          </Button>
        </div>

        <dl className="mt-6 grid grid-cols-2 overflow-hidden rounded-[var(--radius-ticket)] border border-line bg-card md:grid-cols-4">
          {[
            ["Shops", totals.shops],
            ["Active", totals.active],
            ["Customers", totals.customers],
            ["Stamps, last 30 days", totals.stamps],
          ].map(([label, value], i) => (
            <div
              key={label}
              className={cx(
                "px-5 py-4",
                i % 2 === 1 && "border-l border-line",
                i >= 2 && "border-t border-line md:border-t-0",
                i === 2 && "md:border-l",
              )}
            >
              <dt className="text-sm text-stone">{label}</dt>
              <dd className="num mt-1 text-[26px] font-semibold leading-none">{Number(value).toLocaleString("en-IN")}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 overflow-x-auto rounded-[var(--radius-ticket)] border border-line bg-card">
          <table className="w-full min-w-[820px] border-collapse text-left text-[15px]">
            <thead>
              <tr className="border-b border-line text-sm text-stone">
                <th scope="col" className="px-5 py-3 font-medium">Shop</th>
                <th scope="col" className="px-5 py-3 font-medium">Owner</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Customers</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Stamps (30d)</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Redeemed</th>
                <th scope="col" className="px-5 py-3 font-medium">WhatsApp (this month)</th>
                <th scope="col" className="px-5 py-3 font-medium">Live</th>
                <th scope="col" className="px-5 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shops === null ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-stone">
                    Loading…
                  </td>
                </tr>
              ) : shops.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-stone">
                    No shops yet. Create the first tenant to hand an owner their login.
                  </td>
                </tr>
              ) : (
                shops.map((s) => (
                  <tr key={s.id} className={cx("border-b border-line last:border-0", !s.isActive && "text-stone")}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink">{s.name}</p>
                      <a
                        href={`/s/${s.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 text-sm text-stone hover:text-ink"
                      >
                        /s/{s.slug}
                        <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="mt-1.5 flex items-center gap-2 text-xs text-stone hover:text-ink"
                        title={`Card styles: ${s.allowedSkins.map((k) => SKINS[k].name).join(", ")}`}
                      >
                        <span className="flex -space-x-1" aria-hidden>
                          {s.allowedSkins.map((k) => (
                            <span key={k} className="size-3.5 rounded-full border border-card" style={{ background: SKINS[k].swatch[2] }} />
                          ))}
                        </span>
                        <span className="num">
                          {s.allowedSkins.length}/{SKIN_LIST.length} styles · {SKINS[s.customerSkin].name}
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3">
                      {s.owner ? (
                        <>
                          <p>{s.owner.name}</p>
                          <p className="num whitespace-nowrap text-sm text-stone">{formatPhone(s.owner.phone)}</p>
                        </>
                      ) : (
                        <span className="text-muted">None</span>
                      )}
                      <button
                        type="button"
                        onClick={() => openPeople(s.id)}
                        className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-stone underline-offset-4 hover:text-ink hover:underline"
                      >
                        <Users className="size-3.5" aria-hidden />
                        People
                      </button>
                    </td>
                    <td className="num px-5 py-3 text-right">{s.customers.toLocaleString("en-IN")}</td>
                    <td className="num px-5 py-3 text-right">{s.stamps30d.toLocaleString("en-IN")}</td>
                    <td className="num px-5 py-3 text-right">{s.rewardsRedeemed.toLocaleString("en-IN")}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 text-sm">
                          <p className="num">
                            {s.whatsapp.otpThisMonth.toLocaleString("en-IN")} OTP · {s.whatsapp.rewardThisMonth.toLocaleString("en-IN")}
                            {s.whatsapp.monthlyLimit != null ? `/${s.whatsapp.monthlyLimit.toLocaleString("en-IN")}` : ""} alerts
                          </p>
                          <p className="text-stone">
                            {!s.whatsapp.rewardAlertsAllowed
                              ? "Alerts blocked"
                              : s.whatsapp.rewardAlertsEnabled
                                ? "Owner: alerts on"
                                : "Owner: alerts off"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openWhatsApp(s)}
                          aria-label={`WhatsApp settings for ${s.name}`}
                          className="ml-auto inline-flex size-10 items-center justify-center rounded-full text-stone hover:bg-black/[0.04] hover:text-ink"
                        >
                          <Settings2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <Switch checked={s.isActive} onChange={(v) => void toggle(s, v)} label={`${s.name} active`} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        aria-label={`Edit ${s.name}`}
                        className="inline-flex size-10 items-center justify-center rounded-full text-stone hover:bg-black/[0.04] hover:text-ink"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        </>
        )}
      </main>

      <Sheet open={waShop !== null} onClose={() => setWaShop(null)} title={waShop ? `WhatsApp · ${waShop.name}` : "WhatsApp"}>
        {waShop ? (
          <form onSubmit={saveWhatsApp} className="flex flex-col gap-5 pb-1">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[15px] font-medium">Allow reward alerts</p>
                <p className="mt-0.5 text-sm text-stone">
                  Off stops this shop&apos;s reward alerts and hides the owner&apos;s switch. OTP codes are never blocked.
                </p>
              </div>
              <Switch checked={waAllowed} onChange={setWaAllowed} label="Allow reward alerts" />
            </div>
            <Field label="Monthly reward alert limit" optional="optional" hint="Leave empty for no limit. Alerts past the limit are skipped and counted as over limit.">
              {(id) => (
                <Input id={id} type="number" min={0} className="num" value={waLimit} onChange={(e) => setWaLimit(e.target.value)} disabled={!waAllowed} />
              )}
            </Field>
            <p className="flex items-center gap-2 text-sm text-stone">
              <MessageCircle className="size-4" aria-hidden />
              This month: {waShop.whatsapp.otpThisMonth} OTP, {waShop.whatsapp.rewardThisMonth} reward alerts. Owner has alerts{" "}
              {waShop.whatsapp.rewardAlertsEnabled ? "on" : "off"}.
            </p>
            {waError ? <Notice tone="error">{waError}</Notice> : null}
            <Button type="submit" size="lg" loading={waSaving}>
              Save
            </Button>
          </form>
        ) : null}
      </Sheet>

      <Sheet open={editShop !== null} onClose={() => setEditShop(null)} title={editShop ? `Edit ${editShop.name}` : "Edit shop"}>
        {editShop ? (
          <form onSubmit={saveShop} className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
            <Field label="Shop name">
              {(id) => <Input id={id} value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required minLength={2} />}
            </Field>
            <Field label="Shop name (Gujarati)" optional="optional">
              {(id) => <Input id={id} value={editForm.nameGu} onChange={(e) => setEditForm({ ...editForm, nameGu: e.target.value })} className="font-gu" />}
            </Field>
            <Field label="Customer link" hint={`${appUrl || ""}/s/${editForm.slug || "your-shop"}`}>
              {(id) => (
                <Input
                  id={id}
                  value={editForm.slug}
                  onChange={(e) => setEditForm({ ...editForm, slug: slugify(e.target.value) })}
                  required
                  minLength={3}
                />
              )}
            </Field>
            <fieldset className="border-t border-line pt-4">
              <legend className="flex items-center gap-2 text-sm font-medium">
                <Palette className="size-4 text-stone" aria-hidden />
                Card styles the owner can use
              </legend>
              <p className="mt-1 text-sm text-stone">
                Unlock styles as part of the shop&apos;s plan. The owner picks one in Card style. Classic is always included.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {SKIN_LIST.map((meta) => {
                  const on = editForm.allowedSkins.includes(meta.id);
                  const always = meta.id === "classic";
                  return (
                    <label
                      key={meta.id}
                      className={cx(
                        "relative flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors",
                        on ? "border-ink bg-paper" : "border-line hover:border-line-strong",
                        always && "cursor-default",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={on}
                        disabled={always}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            allowedSkins: e.target.checked
                              ? SKIN_LIST.map((m) => m.id).filter((id) => id === meta.id || f.allowedSkins.includes(id))
                              : f.allowedSkins.filter((id) => id !== meta.id),
                          }))
                        }
                      />
                      <span
                        className="grid size-8 shrink-0 grid-cols-2 overflow-hidden rounded-lg border border-line"
                        aria-hidden
                      >
                        {meta.swatch.map((c, i) => (
                          <span key={i} style={{ background: c }} />
                        ))}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{meta.name}</span>
                        <span className="block text-xs text-stone">
                          {always ? "Always included" : editShop.customerSkin === meta.id ? "In use" : on ? "Unlocked" : "Locked"}
                        </span>
                      </span>
                      <span
                        className={cx(
                          "inline-flex size-5 shrink-0 items-center justify-center rounded-md border",
                          on ? "border-ink bg-ink text-paper" : "border-line-strong text-transparent",
                        )}
                        aria-hidden
                      >
                        {on ? <Check className="size-3.5" /> : <Lock className="size-3 text-muted" />}
                      </span>
                    </label>
                  );
                })}
              </div>
              {!editForm.allowedSkins.includes(editShop.customerSkin) ? (
                <Notice tone="warn" className="mt-3">
                  {SKINS[editShop.customerSkin].name} is in use. Locking it puts this shop&apos;s customers back on Classic.
                </Notice>
              ) : null}
            </fieldset>
            {editForm.slug !== editShop.slug ? (
              <Notice tone="warn">
                Changing the link breaks QR codes and links already printed or shared for /s/{editShop.slug}. The owner will need to print a new QR code.
              </Notice>
            ) : null}
            {editError ? <Notice tone="error">{editError}</Notice> : null}
            <Button type="submit" size="lg" loading={editSaving}>
              Save
            </Button>
          </form>
        ) : null}
      </Sheet>

      <Sheet open={open} onClose={() => setOpen(false)} title={createdOwner ? "Shop created" : "New shop"}>
        {createdOwner ? (
          <OneTimePassword name={createdOwner.name} password={createdOwner.password} onDone={() => setOpen(false)} />
        ) : (
        <form onSubmit={create} className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto pb-1">
          <Field label="Shop name">
            {(id) => (
              <Input
                id={id}
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name) }));
                }}
                required
                minLength={2}
              />
            )}
          </Field>
          <Field label="Shop name (Gujarati)" optional="optional">
            {(id) => <Input id={id} value={form.nameGu} onChange={(e) => setForm({ ...form, nameGu: e.target.value })} className="font-gu" />}
          </Field>
          <Field label="Customer link" hint={`${appUrl || ""}/s/${form.slug || "your-shop"}`}>
            {(id) => (
              <Input
                id={id}
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm({ ...form, slug: slugify(e.target.value) });
                }}
                required
                minLength={3}
              />
            )}
          </Field>
          <Field label="Tagline" optional="optional">
            {(id) => <Input id={id} value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />}
          </Field>
          <div className="border-t border-line pt-4">
            <p className="text-sm font-medium">Owner login</p>
          </div>
          <Field label="Owner name">
            {(id) => <Input id={id} value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} required />}
          </Field>
          <Field label="Owner mobile number">
            {(id) => (
              <Input
                id={id}
                value={form.ownerPhone}
                onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                inputMode="tel"
                className="num"
                required
              />
            )}
          </Field>
          <Field
            label="Temporary password"
            optional="optional"
            hint="Leave empty to generate one, shown once after the shop is created. At least 8 characters if you type one."
          >
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                value={form.ownerPassword}
                onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                minLength={8}
              />
            )}
          </Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" size="lg" loading={busy}>
            Create shop
          </Button>
        </form>
        )}
      </Sheet>
    </div>
  );
}
