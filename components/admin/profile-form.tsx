"use client";

import { useRef, useState } from "react";
import { Crosshair, ImagePlus, MessageCircle } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { accentStyle } from "@/lib/color";
import type { DictKey } from "@/lib/i18n";
import { WEEK_DAYS, type DayHours, type OpeningHours, type PublicShop, type SocialLinks } from "@/lib/types";
import { useCroppedUpload } from "./image-crop";
import { useI18n } from "../i18n-provider";
import type { OwnerWhatsAppView } from "@/lib/whatsapp-owner";
import { Button, Field, Input, Notice, Switch, Textarea, cx, useToast } from "../ui";
import { AccentPicker } from "./accent-picker";
import { StandeeGenerator } from "./standee";
import { BillingSection } from "../account/billing-section";

function parseCoord(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const DEFAULT_DAY: DayHours = { open: "10:00", close: "21:00", closed: false };

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  const { lang } = useI18n();
  return (
    <section id={id} className="scroll-mt-24 grid grid-cols-1 gap-5 border-t border-line py-8 first:border-t-0 first:pt-0 md:grid-cols-[220px_minmax(0,1fr)]">
      <h2 className={cx("text-base font-semibold", lang === "gu" && "font-gu")}>{title}</h2>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

export function ProfileForm({
  initialShop,
  appUrl,
  initialWhatsApp,
  modules,
  standeePro = false,
}: {
  modules?: React.ReactNode;
  /** The plan includes premium QR standee designs and sizes. */
  standeePro?: boolean;
  initialShop: PublicShop;
  appUrl: string | null;
  initialWhatsApp: OwnerWhatsAppView;
}) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const logoInput = useRef<HTMLInputElement>(null);

  const [shop, setShop] = useState(initialShop);
  const [hours, setHours] = useState<OpeningHours>(() =>
    Object.fromEntries(WEEK_DAYS.map((d) => [d, initialShop.openingHours[d] ?? DEFAULT_DAY])),
  );
  const [links, setLinks] = useState<Required<SocialLinks>>({
    googleReview: initialShop.socialLinks.googleReview ?? "",
    instagram: initialShop.socialLinks.instagram ?? "",
    facebook: initialShop.socialLinks.facebook ?? "",
    youtube: initialShop.socialLinks.youtube ?? "",
    whatsapp: initialShop.socialLinks.whatsapp ?? "",
  });
  const [billRequired, setBillRequired] = useState(initialShop.pinBillRequired);
  const [stampsPerBill, setStampsPerBill] = useState(initialShop.stampsPerBill);
  const [phoneStampBy, setPhoneStampBy] = useState(initialShop.phoneStampBy);
  const [lat, setLat] = useState(initialShop.lat != null ? String(initialShop.lat) : "");
  const [lng, setLng] = useState(initialShop.lng != null ? String(initialShop.lng) : "");
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const logoCrop = useCroppedUpload("logo");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wa, setWa] = useState(initialWhatsApp);
  const [waSaving, setWaSaving] = useState(false);

  const [proofSaving, setProofSaving] = useState(false);
  async function toggleSocialProof(showSocialProof: boolean) {
    setProofSaving(true);
    patch({ showSocialProof });
    try {
      await api("/api/merchant/shop", { method: "PATCH", body: { showSocialProof } });
      toast(t("common.saved"), "success");
    } catch (err) {
      patch({ showSocialProof: !showSocialProof });
      toast(describe(err), "error");
    } finally {
      setProofSaving(false);
    }
  }

  async function toggleRewardAlerts(rewardAlertsEnabled: boolean) {
    setWaSaving(true);
    setWa((w) => ({ ...w, enabled: rewardAlertsEnabled }));
    try {
      setWa(await api<OwnerWhatsAppView>("/api/merchant/whatsapp", { method: "PATCH", body: { rewardAlertsEnabled } }));
      toast(t("common.saved"), "success");
    } catch (err) {
      setWa((w) => ({ ...w, enabled: !rewardAlertsEnabled }));
      toast(describe(err), "error");
    } finally {
      setWaSaving(false);
    }
  }

  const patch = (p: Partial<PublicShop>) => setShop((s) => ({ ...s, ...p }));
  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));

  function captureLocation() {
    if (!("geolocation" in navigator)) {
      setLocationNote(t("profile.geoDenied"));
      return;
    }
    setLocating(true);
    setLocationNote(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setLocationNote(t("profile.captured", { m: Math.round(pos.coords.accuracy) }));
        setLocating(false);
      },
      () => {
        setLocationNote(t("profile.geoDenied"));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  async function onLogo(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const url = await logoCrop.start(file);
      if (url) patch({ logoUrl: url });
    } catch (err) {
      setError(describe(err));
    } finally {
      setUploading(false);
      if (logoInput.current) logoInput.current.value = "";
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await api<{ shop: PublicShop }>("/api/merchant/shop", {
        method: "PATCH",
        body: {
          name: shop.name.trim(),
          nameGu: shop.nameGu?.trim() || null,
          tagline: shop.tagline?.trim() || null,
          logoUrl: shop.logoUrl || null,
          address: shop.address?.trim() || null,
          lat: parseCoord(lat),
          lng: parseCoord(lng),
          openingHours: hours,
          socialLinks: links,
          pinBillRequired: billRequired,
          stampsPerBill,
          phoneStampBy,
          themeAccent: shop.themeAccent.toUpperCase(),
        },
      });
      setShop(res.shop);
      toast(t("common.saved"), "success");
    } catch (err) {
      setError(describe(err));
    } finally {
      setSaving(false);
    }
  }

  const linkFields: { key: keyof SocialLinks; label: string; placeholder: string }[] = [
    { key: "googleReview", label: t("profile.googleReview"), placeholder: "https://g.page/r/…/review" },
    { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/yourshop" },
    { key: "whatsapp", label: "WhatsApp", placeholder: "https://wa.me/91XXXXXXXXXX" },
    { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/yourshop" },
    { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@yourshop" },
  ];

  return (
    <div style={accentStyle(shop.themeAccent)}>
      {logoCrop.element}
      <h1 className={cx("text-2xl font-semibold tracking-tight", gu)}>{t("profile.title")}</h1>

      {modules ? <div className="mt-8 border-b border-line pb-2">{modules}</div> : null}

      <form onSubmit={save} className="mt-8">
        <Section title={t("profile.basics")}>
          <div className="flex items-center gap-4">
            {shop.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shop.logoUrl} alt="" className="size-16 rounded-full border border-line object-cover" />
            ) : (
              <div className="flex size-16 items-center justify-center rounded-full bg-accent text-xl font-semibold text-accent-ink">
                {shop.name.charAt(0)}
              </div>
            )}
            <input
              ref={logoInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => void onLogo(e.target.files?.[0])}
            />
            <Button variant="secondary" loading={uploading} onClick={() => logoInput.current?.click()}>
              <ImagePlus className="size-4" aria-hidden />
              <span className={gu}>{t("profile.uploadLogo")}</span>
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("profile.name")}>
              {(id) => <Input id={id} value={shop.name} onChange={(e) => patch({ name: e.target.value })} required maxLength={80} />}
            </Field>
            <Field label={t("profile.nameGu")} optional={t("common.optional")}>
              {(id) => (
                <Input id={id} value={shop.nameGu ?? ""} onChange={(e) => patch({ nameGu: e.target.value })} maxLength={80} className="font-gu" />
              )}
            </Field>
          </div>
          <Field label={t("profile.tagline")} optional={t("common.optional")}>
            {(id) => <Input id={id} value={shop.tagline ?? ""} onChange={(e) => patch({ tagline: e.target.value })} maxLength={120} />}
          </Field>
          <Field label={t("profile.address")} optional={t("common.optional")}>
            {(id) => <Textarea id={id} value={shop.address ?? ""} onChange={(e) => patch({ address: e.target.value })} maxLength={240} rows={2} />}
          </Field>
        </Section>

        <Section title={t("profile.location")}>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" loading={locating} onClick={captureLocation}>
              <Crosshair className="size-4" aria-hidden />
              <span className={gu}>{locating ? t("profile.capturing") : t("profile.capture")}</span>
            </Button>
            {locationNote ? <span className={cx("text-sm text-stone", gu)}>{locationNote}</span> : null}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("profile.lat")}>
              {(id) => (
                <Input
                  id={id}
                  inputMode="decimal"
                  className="num"
                  value={lat}
                  onChange={(e) => setLat(e.target.value.replace(/[^\d.-]/g, ""))}
                  placeholder={t("profile.noLocation")}
                />
              )}
            </Field>
            <Field label={t("profile.lng")}>
              {(id) => (
                <Input
                  id={id}
                  inputMode="decimal"
                  className="num"
                  value={lng}
                  onChange={(e) => setLng(e.target.value.replace(/[^\d.-]/g, ""))}
                />
              )}
            </Field>
          </div>
        </Section>

        <Section title={t("profile.hours")}>
          <div className="divide-y divide-line rounded-xl border border-line bg-card">
            {WEEK_DAYS.map((day) => {
              const h = hours[day] ?? DEFAULT_DAY;
              const set = (p: Partial<DayHours>) => setHours((all) => ({ ...all, [day]: { ...h, ...p } }));
              return (
                <div key={day} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <span className={cx("w-28 text-[15px] font-medium", gu)}>{t(`day.${day}` as DictKey)}</span>
                  <label className="flex h-11 items-center gap-2 text-sm text-stone">
                    <input
                      type="checkbox"
                      checked={h.closed}
                      onChange={(e) => set({ closed: e.target.checked })}
                      className="size-5 accent-[var(--accent)]"
                    />
                    <span className={gu}>{t("profile.closedDay")}</span>
                  </label>
                  {!h.closed ? (
                    <div className="ml-auto flex items-center gap-2">
                      <input
                        type="time"
                        value={h.open}
                        onChange={(e) => set({ open: e.target.value })}
                        aria-label={`${t(`day.${day}` as DictKey)} ${t("profile.open")}`}
                        className="num h-11 rounded-lg border border-line bg-card px-2 text-[15px]"
                      />
                      <span className="text-muted">–</span>
                      <input
                        type="time"
                        value={h.close}
                        onChange={(e) => set({ close: e.target.value })}
                        aria-label={`${t(`day.${day}` as DictKey)} ${t("profile.close")}`}
                        className="num h-11 rounded-lg border border-line bg-card px-2 text-[15px]"
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Section>

        <Section title={t("profile.links")}>
          {linkFields.map((f) => (
            <Field key={f.key} label={f.label} optional={t("common.optional")}>
              {(id) => (
                <Input
                  id={id}
                  type="url"
                  inputMode="url"
                  value={links[f.key]}
                  onChange={(e) => setLinks((l) => ({ ...l, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                />
              )}
            </Field>
          ))}
        </Section>

        <Section title={t("profile.counter")}>
          <p className={cx("-mt-1 text-sm text-stone", gu)}>
            {t("profile.counterHint")} {t("profile.rulesMoved")}
          </p>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-card px-4 py-3">
            <div>
              <p className={cx("text-[15px] font-medium", gu)}>{t("profile.billRequired")}</p>
              <p className={cx("text-sm text-stone", gu)}>{t("profile.billRequiredHint")}</p>
            </div>
            <Switch checked={billRequired} onChange={setBillRequired} label={t("profile.billRequired")} />
          </div>
          <Choice
            title={t("profile.stampsPerBill")}
            hint={t("profile.stampsPerBillHint")}
            value={stampsPerBill}
            onChange={setStampsPerBill}
            options={[
              { value: "ONE", label: t("profile.stampsPerBill.one"), hint: t("profile.stampsPerBill.oneHint") },
              { value: "ALL", label: t("profile.stampsPerBill.all"), hint: t("profile.stampsPerBill.allHint") },
            ]}
          />
          <Choice
            title={t("profile.phoneStampBy")}
            hint={t("profile.phoneStampByHint")}
            value={phoneStampBy}
            onChange={setPhoneStampBy}
            options={[
              { value: "OWNER_AND_STAFF", label: t("profile.phoneStampBy.staff"), hint: t("profile.phoneStampBy.staffHint") },
              { value: "OWNER", label: t("profile.phoneStampBy.owner"), hint: t("profile.phoneStampBy.ownerHint") },
            ]}
          />
        </Section>

        <Section title={t("profile.accent")}>
          <AccentPicker value={shop.themeAccent} onChange={(v) => patch({ themeAccent: v })} label={t("profile.accent")} />
        </Section>

        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 border-t border-line bg-paper/95 px-4 py-4 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:bottom-0 lg:-mx-10 lg:px-10">
          {error ? <Notice tone="error" className="mb-3">{error}</Notice> : null}
          <Button type="submit" size="lg" loading={saving}>
            <span className={gu}>{t("common.save")}</span>
          </Button>
        </div>
      </form>

      <div className="mt-10">
        <Section title={t("profile.whatsapp")}>
          <p className={cx("flex items-start gap-2 text-[15px] text-stone", gu)}>
            <MessageCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("profile.waVerify")}
          </p>
          {wa.testMode ? <Notice tone="warn"><span className={gu}>{t("profile.waTestMode")}</span></Notice> : null}
          {!wa.platformRewardAlerts ? (
            <p className={cx("text-sm text-stone", gu)}>{t("profile.waUnavailable")}</p>
          ) : !wa.allowed ? (
            <p className={cx("text-sm text-stone", gu)}>{t("profile.waBlocked")}</p>
          ) : (
            <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-card px-4 py-3">
              <div>
                <p className={cx("text-[15px] font-medium", gu)}>{t("profile.waAlerts")}</p>
                <p className={cx("mt-0.5 text-sm text-stone", gu)}>{t("profile.waAlertsHint")}</p>
                <p className={cx("num mt-1 text-sm text-stone", gu)}>
                  {wa.limit != null
                    ? t("profile.waUsedLimit", { n: wa.sentThisMonth, limit: wa.limit })
                    : t("profile.waUsed", { n: wa.sentThisMonth })}
                </p>
              </div>
              <Switch checked={wa.enabled} onChange={(v) => void toggleRewardAlerts(v)} label={t("profile.waAlerts")} disabled={waSaving} />
            </div>
          )}
        </Section>
      </div>

      <div className="mt-10">
        <Section title={t("profile.customerCard")}>
          <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-card px-4 py-3">
            <div>
              <p className={cx("text-[15px] font-medium", gu)}>{t("profile.socialProof")}</p>
              <p className={cx("mt-0.5 text-sm text-stone", gu)}>{t("profile.socialProofHint")}</p>
            </div>
            <Switch
              checked={shop.showSocialProof}
              onChange={(v) => void toggleSocialProof(v)}
              label={t("profile.socialProof")}
              disabled={proofSaving}
            />
          </div>
        </Section>
      </div>

      <div className="mt-10">
        <Section title={t("billing.title")} id="billing">
          <BillingSection />
        </Section>
        <Section title={t("profile.standee")} id="standee">
          <StandeeGenerator
            slug={shop.slug}
            appUrl={appUrl}
            name={shop.name}
            nameGu={shop.nameGu}
            tagline={shop.tagline}
            accent={shop.themeAccent}
            pro={standeePro}
          />
        </Section>
      </div>
    </div>
  );
}

/** A two-or-more way choice shown as cards, for counter rules. */
function Choice<V extends string>({
  title,
  hint,
  value,
  onChange,
  options,
}: {
  title: string;
  hint: string;
  value: V;
  onChange: (v: V) => void;
  options: { value: V; label: string; hint: string }[];
}) {
  const { lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  return (
    <fieldset className="rounded-xl border border-line bg-card px-4 py-3">
      <legend className="sr-only">{title}</legend>
      <p className={cx("text-[15px] font-medium", gu)}>{title}</p>
      <p className={cx("text-sm text-stone", gu)}>{hint}</p>
      <div role="radiogroup" aria-label={title} className="mt-3 grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.value)}
              className={cx(
                "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors",
                on ? "border-accent bg-accent/[0.07] ring-1 ring-accent" : "border-line hover:border-line-strong",
              )}
            >
              <span
                aria-hidden
                className={cx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2", on ? "border-accent" : "border-line-strong")}
              >
                {on ? <span className="size-1.5 rounded-full bg-accent" /> : null}
              </span>
              <span className="min-w-0">
                <span className={cx("block text-[15px] font-medium", gu)}>{o.label}</span>
                <span className={cx("mt-0.5 block text-sm text-stone", gu)}>{o.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
