"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Camera, Pencil, Plus, Trash2, UtensilsCrossed, X } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import type { DictKey } from "@/lib/i18n";
import type { DietName } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { DietMark } from "../customer/modules";
import { Button, Field, Input, Notice, Sheet, Switch, Textarea, cx, useToast } from "../ui";
import { useCroppedUpload } from "./image-crop";

interface Item {
  id: string;
  sectionId: string;
  name: string;
  nameGu: string | null;
  description: string | null;
  price: number | null;
  imageUrl: string | null;
  diet: DietName | null;
  isAvailable: boolean;
  redeemable: boolean;
}

interface Section {
  id: string;
  name: string;
  nameGu: string | null;
  items: Item[];
}

type ItemDraft = Omit<Item, "id"> & { id: string | null; priceText: string };

const DIETS: DietName[] = ["VEG", "NONVEG", "EGG"];

export function MenuEditor({ enabled, allowed }: { enabled: boolean; allowed: boolean }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [sections, setSections] = useState<Section[] | null>(null);
  const [sectionSheet, setSectionSheet] = useState<{ id: string | null; name: string; nameGu: string } | null>(null);
  const [item, setItem] = useState<ItemDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const crop = useCroppedUpload("reward");
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));

  async function load() {
    try {
      const res = await api<{ sections: Section[] }>("/api/merchant/menu");
      setSections(res.sections);
    } catch (err) {
      setError(describe(err));
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(fn: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      if (done) toast(done, "success");
      return true;
    } catch (err) {
      setError(describe(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveSection() {
    if (!sectionSheet) return;
    const body = { name: sectionSheet.name, nameGu: sectionSheet.nameGu || null };
    const ok = await run(() =>
      sectionSheet.id
        ? api(`/api/merchant/menu/sections/${sectionSheet.id}`, { method: "PATCH", body })
        : api("/api/merchant/menu/sections", { body }),
    );
    if (ok) setSectionSheet(null);
  }

  async function saveItem() {
    if (!item) return;
    const price = item.priceText.trim() ? Math.round(Number(item.priceText)) : null;
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      setError(t("menu.badPrice"));
      return;
    }
    const body = {
      sectionId: item.sectionId,
      name: item.name,
      nameGu: item.nameGu || null,
      description: item.description || null,
      price,
      imageUrl: item.imageUrl || null,
      diet: item.diet,
      isAvailable: item.isAvailable,
      redeemable: item.redeemable,
    };
    const ok = await run(() =>
      item.id ? api(`/api/merchant/menu/items/${item.id}`, { method: "PATCH", body }) : api("/api/merchant/menu/items", { body }),
    );
    if (ok) setItem(null);
  }

  async function onPhoto(file: File | undefined) {
    if (fileRef.current) fileRef.current.value = "";
    if (!file || !item) return;
    setUploading(true);
    try {
      const url = await crop.start(file);
      if (url) setItem((d) => (d ? { ...d, imageUrl: url } : d));
    } catch (err) {
      setError(describe(err));
    } finally {
      setUploading(false);
    }
  }

  const newItem = (sectionId: string): ItemDraft => ({
    id: null,
    sectionId,
    name: "",
    nameGu: "",
    description: "",
    price: null,
    priceText: "",
    imageUrl: null,
    diet: null,
    isAvailable: true,
    redeemable: false,
  });

  return (
    <div>
      {crop.element}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className={cx("text-2xl font-semibold tracking-tight", gu)}>{t("menuAdmin.title")}</h1>
          <p className={cx("mt-1 text-sm text-stone", gu)}>{t("menuAdmin.subtitle")}</p>
        </div>
        <Button variant="primary" onClick={() => setSectionSheet({ id: null, name: "", nameGu: "" })} disabled={!allowed}>
          <Plus className="size-4" aria-hidden />
          <span className={gu}>{t("menuAdmin.addSection")}</span>
        </Button>
      </div>

      {!allowed ? (
        <Notice tone="warn" className={cx("mt-5", gu)}>
          {t("modules.notInPlan")}
        </Notice>
      ) : !enabled ? (
        <Notice tone="warn" className={cx("mt-5", gu)}>
          {t("menuAdmin.off")}{" "}
          <Link href="/admin/profile" className="font-semibold underline underline-offset-4">
            {t("menuAdmin.turnOn")}
          </Link>
        </Notice>
      ) : null}
      {error ? (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      ) : null}

      {sections === null ? (
        <p className={cx("mt-8 text-sm text-stone", gu)}>{t("common.loading")}</p>
      ) : sections.length === 0 ? (
        <div className="ticket mt-6 flex flex-col items-center px-6 py-10 text-center">
          <UtensilsCrossed className="size-10 text-muted" aria-hidden />
          <p className={cx("mt-3 text-[17px] font-semibold", gu)}>{t("menuAdmin.empty")}</p>
          <p className={cx("mt-1 max-w-sm text-sm text-stone", gu)}>{t("menuAdmin.emptyHint")}</p>
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {sections.map((s, si) => (
            <section key={s.id} className="ticket overflow-hidden">
              <header className="flex items-center gap-2 border-b border-line px-4 py-3">
                <h2 className={cx("min-w-0 flex-1 truncate text-[17px] font-semibold", lang === "gu" && s.nameGu && "font-gu")}>
                  {lang === "gu" && s.nameGu ? s.nameGu : s.name}
                  <span className="num ml-2 text-sm font-normal text-stone">{s.items.length}</span>
                </h2>
                <IconBtn label={t("menuAdmin.moveUp")} disabled={busy || si === 0} onClick={() => void run(() => api(`/api/merchant/menu/sections/${s.id}`, { method: "PATCH", body: { move: "up" } }))}>
                  <ArrowUp className="size-4" />
                </IconBtn>
                <IconBtn
                  label={t("menuAdmin.moveDown")}
                  disabled={busy || si === sections.length - 1}
                  onClick={() => void run(() => api(`/api/merchant/menu/sections/${s.id}`, { method: "PATCH", body: { move: "down" } }))}
                >
                  <ArrowDown className="size-4" />
                </IconBtn>
                <IconBtn label={t("menuAdmin.editSection")} disabled={busy} onClick={() => setSectionSheet({ id: s.id, name: s.name, nameGu: s.nameGu ?? "" })}>
                  <Pencil className="size-4" />
                </IconBtn>
                <IconBtn
                  label={t("menuAdmin.deleteSection")}
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(t("menuAdmin.deleteSectionConfirm", { name: s.name, n: s.items.length })))
                      void run(() => api(`/api/merchant/menu/sections/${s.id}`, { method: "DELETE" }), t("menuAdmin.deleted"));
                  }}
                >
                  <Trash2 className="size-4" />
                </IconBtn>
              </header>
              <ul className="divide-y divide-line">
                {s.items.map((it, ii) => (
                  <li key={it.id} className={cx("flex items-center gap-3 px-4 py-3", !it.isAvailable && "bg-black/[0.02]")}>
                    {it.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.imageUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-black/[0.04] text-muted">
                        <UtensilsCrossed className="size-5" aria-hidden />
                      </span>
                    )}
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setItem({ ...it, priceText: it.price != null ? String(it.price) : "" })}>
                      <span className="flex items-center gap-1.5">
                        {it.diet ? <DietMark diet={it.diet} /> : null}
                        <span className="truncate text-[15px] font-medium">{it.name}</span>
                      </span>
                      <span className={cx("mt-0.5 flex flex-wrap gap-x-2 text-xs text-stone", gu)}>
                        {it.price != null ? <span className="num">₹{it.price.toLocaleString("en-IN")}</span> : null}
                        {!it.isAvailable ? <span className="font-semibold text-decline">{t("menu.soldOut")}</span> : null}
                        {it.redeemable ? <span className="font-semibold text-accent">{t("menu.redeemable")}</span> : null}
                      </span>
                    </button>
                    <Switch
                      checked={it.isAvailable}
                      disabled={busy}
                      label={t("menuAdmin.available")}
                      onChange={(v) => void run(() => api(`/api/merchant/menu/items/${it.id}`, { method: "PATCH", body: { isAvailable: v } }))}
                    />
                    <div className="hidden flex-col sm:flex">
                      <IconBtn label={t("menuAdmin.moveUp")} disabled={busy || ii === 0} onClick={() => void run(() => api(`/api/merchant/menu/items/${it.id}`, { method: "PATCH", body: { move: "up" } }))}>
                        <ArrowUp className="size-3.5" />
                      </IconBtn>
                      <IconBtn
                        label={t("menuAdmin.moveDown")}
                        disabled={busy || ii === s.items.length - 1}
                        onClick={() => void run(() => api(`/api/merchant/menu/items/${it.id}`, { method: "PATCH", body: { move: "down" } }))}
                      >
                        <ArrowDown className="size-3.5" />
                      </IconBtn>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line px-4 py-2.5">
                <Button variant="ghost" size="sm" onClick={() => setItem(newItem(s.id))} disabled={!allowed}>
                  <Plus className="size-4" aria-hidden />
                  <span className={gu}>{t("menuAdmin.addItem")}</span>
                </Button>
              </div>
            </section>
          ))}
        </div>
      )}

      <Sheet
        open={sectionSheet !== null}
        onClose={() => setSectionSheet(null)}
        title={sectionSheet?.id ? t("menuAdmin.editSection") : t("menuAdmin.addSection")}
        closeLabel={t("common.close")}
      >
        {sectionSheet ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveSection();
            }}
          >
            <Field label={t("menuAdmin.sectionName")}>
              {(id) => (
                <Input id={id} value={sectionSheet.name} maxLength={60} required autoFocus placeholder={t("menuAdmin.sectionPlaceholder")} onChange={(e) => setSectionSheet({ ...sectionSheet, name: e.target.value })} />
              )}
            </Field>
            <Field label={t("menuAdmin.nameGu")} optional={t("common.optional")}>
              {(id) => <Input id={id} value={sectionSheet.nameGu} maxLength={60} className="font-gu" onChange={(e) => setSectionSheet({ ...sectionSheet, nameGu: e.target.value })} />}
            </Field>
            <Button type="submit" variant="primary" block loading={busy}>
              <span className={gu}>{t("common.save")}</span>
            </Button>
          </form>
        ) : null}
      </Sheet>

      <Sheet open={item !== null} onClose={() => setItem(null)} title={item?.id ? t("menuAdmin.editItem") : t("menuAdmin.addItem")} closeLabel={t("common.close")}>
        {item ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveItem();
            }}
          >
            <div className="flex items-center gap-3">
              {item.imageUrl ? (
                <span className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.imageUrl} alt="" className="size-20 rounded-xl object-cover" />
                  <button
                    type="button"
                    aria-label={t("menuAdmin.removePhoto")}
                    onClick={() => setItem({ ...item, imageUrl: null })}
                    className="absolute -right-2 -top-2 flex size-7 items-center justify-center rounded-full border border-line bg-card"
                  >
                    <X className="size-4" />
                  </button>
                </span>
              ) : null}
              <Button variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                <Camera className="size-4" aria-hidden />
                <span className={gu}>{item.imageUrl ? t("menuAdmin.changePhoto") : t("menuAdmin.addPhoto")}</span>
              </Button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0])} />
            </div>
            <Field label={t("menuAdmin.itemName")}>
              {(id) => <Input id={id} value={item.name} maxLength={80} required onChange={(e) => setItem({ ...item, name: e.target.value })} />}
            </Field>
            <Field label={t("menuAdmin.nameGu")} optional={t("common.optional")}>
              {(id) => <Input id={id} value={item.nameGu ?? ""} maxLength={80} className="font-gu" onChange={(e) => setItem({ ...item, nameGu: e.target.value })} />}
            </Field>
            <Field label={t("menuAdmin.description")} optional={t("common.optional")}>
              {(id) => <Textarea id={id} rows={2} maxLength={240} value={item.description ?? ""} onChange={(e) => setItem({ ...item, description: e.target.value })} />}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t("menuAdmin.price")} optional={t("common.optional")}>
                {(id) => (
                  <Input id={id} type="number" min={0} inputMode="numeric" className="num" value={item.priceText} onChange={(e) => setItem({ ...item, priceText: e.target.value })} />
                )}
              </Field>
              {sections && sections.length > 1 ? (
                <Field label={t("menuAdmin.section")}>
                  {(id) => (
                    <select id={id} value={item.sectionId} onChange={(e) => setItem({ ...item, sectionId: e.target.value })} className="h-12 w-full rounded-xl border border-line bg-card px-3 text-[15px]">
                      {sections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              ) : null}
            </div>
            <fieldset>
              <legend className={cx("mb-2 text-sm font-medium", gu)}>{t("menuAdmin.diet")}</legend>
              <div className="flex flex-wrap gap-2">
                {[null, ...DIETS].map((d) => (
                  <button
                    key={d ?? "none"}
                    type="button"
                    aria-pressed={item.diet === d}
                    onClick={() => setItem({ ...item, diet: d })}
                    className={cx(
                      "inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-sm",
                      item.diet === d ? "border-ink bg-ink text-paper" : "border-line bg-card text-stone",
                      gu,
                    )}
                  >
                    {d ? <DietMark diet={d} decorative /> : null}
                    {d ? t(`menu.diet.${d}` as DictKey) : t("menuAdmin.dietNone")}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
              <span className={cx("text-[15px]", gu)}>{t("menuAdmin.available")}</span>
              <Switch checked={item.isAvailable} label={t("menuAdmin.available")} onChange={(v) => setItem({ ...item, isAvailable: v })} />
            </label>
            <label className="flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
              <span>
                <span className={cx("block text-[15px]", gu)}>{t("menu.redeemable")}</span>
                <span className={cx("block text-sm text-stone", gu)}>{t("menuAdmin.redeemableHint")}</span>
              </span>
              <Switch checked={item.redeemable} label={t("menu.redeemable")} onChange={(v) => setItem({ ...item, redeemable: v })} />
            </label>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Button type="submit" variant="primary" block loading={busy}>
              <span className={gu}>{t("common.save")}</span>
            </Button>
            {item.id ? (
              <Button
                variant="decline"
                block
                disabled={busy}
                onClick={() => {
                  if (window.confirm(t("menuAdmin.deleteItemConfirm", { name: item.name })))
                    void run(() => api(`/api/merchant/menu/items/${item.id}`, { method: "DELETE" }), t("menuAdmin.deleted")).then((ok) => ok && setItem(null));
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                <span className={gu}>{t("menuAdmin.deleteItem")}</span>
              </Button>
            ) : null}
          </form>
        ) : null}
      </Sheet>
    </div>
  );
}

export function IconBtn({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-stone hover:bg-black/[0.05] hover:text-ink disabled:opacity-30"
    >
      {children}
    </button>
  );
}
