"use client";

import type { CSSProperties } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { ApiError, api, uploadImage } from "@/lib/api-client";
import { accentStyle } from "@/lib/color";
import { STAMP_ICONS } from "@/lib/validation";
import type { PublicOffer } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { StampCard, offerTitle } from "../stamp-card";
import { StampIcon } from "../stamp-icon";
import { Button, Field, Input, Notice, Switch, Textarea, cx, useToast } from "../ui";
import { AccentPicker } from "./accent-picker";

interface OfferRow extends PublicOffer {
  isActive: boolean;
  sortOrder: number;
  cardCount: number;
}

interface RewardDraft {
  key: string;
  id?: string;
  stampsRequired: number;
  rewardTitle: string;
  rewardNote: string;
}

interface Draft {
  id?: string;
  title: string;
  titleGu: string;
  description: string;
  bannerUrl: string;
  totalStamps: number;
  stampIcon: string;
  isActive: boolean;
  sortOrder: number;
  rewards: RewardDraft[];
}

let keySeq = 0;
const newKey = () => `r${++keySeq}`;

function emptyDraft(sortOrder: number): Draft {
  return {
    title: "",
    titleGu: "",
    description: "",
    bannerUrl: "",
    totalStamps: 6,
    stampIcon: "stamp",
    isActive: true,
    sortOrder,
    rewards: [{ key: newKey(), stampsRequired: 6, rewardTitle: "", rewardNote: "" }],
  };
}

function toDraft(o: OfferRow): Draft {
  return {
    id: o.id,
    title: o.title,
    titleGu: o.titleGu ?? "",
    description: o.description ?? "",
    bannerUrl: o.bannerUrl ?? "",
    totalStamps: o.totalStamps,
    stampIcon: o.stampIcon,
    isActive: o.isActive,
    sortOrder: o.sortOrder,
    rewards: o.rewards.map((r) => ({
      key: newKey(),
      id: r.id,
      stampsRequired: r.stampsRequired,
      rewardTitle: r.rewardTitle,
      rewardNote: r.rewardNote ?? "",
    })),
  };
}

export function OffersBuilder({ initialAccent }: { initialAccent: string }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";

  const [offers, setOffers] = useState<OfferRow[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [accent, setAccent] = useState(initialAccent);
  const [savedAccent, setSavedAccent] = useState(initialAccent);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const res = await api<{ offers: OfferRow[] }>("/api/merchant/offers");
    setOffers(res.offers);
  }, []);

  useEffect(() => {
    load().catch(() => setOffers([]));
  }, [load]);

  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));

  function openEditor(next: Draft) {
    setDraft(next);
    setError(null);
    requestAnimationFrame(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function patch(p: Partial<Draft>) {
    setDraft((d) => (d ? { ...d, ...p } : d));
  }

  function patchReward(key: string, p: Partial<RewardDraft>) {
    setDraft((d) => (d ? { ...d, rewards: d.rewards.map((r) => (r.key === key ? { ...r, ...p } : r)) } : d));
  }

  async function toggleActive(offer: OfferRow, isActive: boolean) {
    setOffers((list) => list?.map((o) => (o.id === offer.id ? { ...o, isActive } : o)) ?? list);
    try {
      await api(`/api/merchant/offers/${offer.id}`, { method: "PATCH", body: { isActive } });
      toast(isActive ? t("offers.toggledOn") : t("offers.toggledOff"), "success");
    } catch (err) {
      toast(describe(err), "error");
      void load();
    }
  }

  async function onBanner(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      patch({ bannerUrl: await uploadImage(file, "banner") });
    } catch (err) {
      setError(describe(err));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    const body = {
      title: draft.title.trim(),
      titleGu: draft.titleGu.trim() || null,
      description: draft.description.trim() || null,
      bannerUrl: draft.bannerUrl || null,
      totalStamps: draft.totalStamps,
      stampIcon: draft.stampIcon,
      isActive: draft.isActive,
      sortOrder: draft.sortOrder,
      rewards: [...draft.rewards]
        .sort((a, b) => a.stampsRequired - b.stampsRequired)
        .map((r) => ({
          id: r.id,
          stampsRequired: r.stampsRequired,
          rewardTitle: r.rewardTitle.trim(),
          rewardNote: r.rewardNote.trim() || null,
        })),
    };
    try {
      if (accent.toUpperCase() !== savedAccent.toUpperCase()) {
        await api("/api/merchant/shop", { method: "PATCH", body: { themeAccent: accent.toUpperCase() } });
        setSavedAccent(accent);
      }
      if (draft.id) await api(`/api/merchant/offers/${draft.id}`, { method: "PATCH", body });
      else await api("/api/merchant/offers", { body });
      toast(draft.id ? t("offers.updated") : t("offers.created"), "success");
      setDraft(null);
      await load();
    } catch (err) {
      setError(describe(err));
    } finally {
      setSaving(false);
    }
  }

  const preview: PublicOffer | null = draft
    ? {
        id: "preview",
        title: draft.title || t("offers.fieldTitle"),
        titleGu: draft.titleGu || null,
        description: draft.description || null,
        bannerUrl: draft.bannerUrl || null,
        totalStamps: draft.totalStamps,
        stampIcon: draft.stampIcon,
        rewards: [...draft.rewards]
          .sort((a, b) => a.stampsRequired - b.stampsRequired)
          .map((r) => ({
            id: r.key,
            stampsRequired: r.stampsRequired,
            rewardTitle: r.rewardTitle || t("offers.rewardTitle"),
            rewardNote: r.rewardNote || null,
          })),
      }
    : null;
  const previewStamps = draft ? Math.min(Math.max(1, Math.floor(draft.totalStamps / 2)), draft.totalStamps) : 0;

  return (
    <div style={accentStyle(accent)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={cx("text-2xl font-semibold tracking-tight", gu)}>{t("offers.title")}</h1>
        {!draft ? (
          <Button onClick={() => openEditor(emptyDraft(offers?.length ?? 0))}>
            <Plus className="size-4" aria-hidden />
            <span className={gu}>{t("offers.new")}</span>
          </Button>
        ) : null}
      </div>

      {!draft ? (
        offers === null ? (
          <p className={cx("mt-6 text-stone", gu)}>{t("common.loading")}</p>
        ) : offers.length === 0 ? (
          <div className="mt-6 rounded-[var(--radius-ticket)] border border-dashed border-line-strong px-6 py-12 text-center">
            <p className={cx("text-[15px] text-stone", gu)}>{t("offers.empty")}</p>
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {offers.map((o) => (
              <li key={o.id} className={cx("ticket p-5", !o.isActive && "opacity-70")}>
                <div className="flex items-start gap-4">
                  <span className="stamp-seal size-12 shrink-0" style={{ ["--seal-rot" as string]: "-8deg" } as CSSProperties}>
                    <StampIcon name={o.stampIcon} className="size-5" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cx("text-[17px] font-semibold leading-snug", lang === "gu" && o.titleGu && "font-gu")}>
                      {offerTitle(o, lang)}
                    </p>
                    <p className={cx("num mt-1 text-sm text-stone", gu)}>
                      {o.totalStamps} {t("card.stamps")}, {t("offers.cards", { n: o.cardCount })}
                    </p>
                  </div>
                  <Switch checked={o.isActive} onChange={(v) => void toggleActive(o, v)} label={t("offers.fieldActive")} />
                </div>
                <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">
                  {o.rewards.map((r) => (
                    <li key={r.id} className="flex gap-3">
                      <span className="num w-6 shrink-0 font-semibold text-accent">{r.stampsRequired}</span>
                      <span className="text-ink">{r.rewardTitle}</span>
                    </li>
                  ))}
                </ul>
                <Button variant="secondary" size="sm" className="mt-4 h-11" onClick={() => openEditor(toDraft(o))}>
                  <Pencil className="size-4" aria-hidden />
                  <span className={gu}>{t("common.edit")}</span>
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div ref={editorRef} className="mt-6 grid grid-cols-1 scroll-mt-32 gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
          <form
            className="flex flex-col gap-6"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <h2 className={cx("text-lg font-semibold", gu)}>{draft.id ? t("offers.edit") : t("offers.create")}</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t("offers.fieldTitle")}>
                {(id) => <Input id={id} value={draft.title} onChange={(e) => patch({ title: e.target.value })} required maxLength={80} />}
              </Field>
              <Field label={t("offers.fieldTitleGu")} optional={t("common.optional")}>
                {(id) => (
                  <Input id={id} value={draft.titleGu} onChange={(e) => patch({ titleGu: e.target.value })} maxLength={80} className="font-gu" />
                )}
              </Field>
            </div>

            <Field label={t("offers.fieldDescription")} optional={t("common.optional")}>
              {(id) => (
                <Textarea id={id} value={draft.description} onChange={(e) => patch({ description: e.target.value })} maxLength={300} rows={2} />
              )}
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t("offers.fieldStamps")}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min={2}
                    max={20}
                    value={draft.totalStamps}
                    onChange={(e) => patch({ totalStamps: Math.min(20, Math.max(2, Number(e.target.value) || 2)) })}
                    className="num"
                  />
                )}
              </Field>
              <Field label={t("offers.fieldOrder")}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    min={0}
                    max={999}
                    value={draft.sortOrder}
                    onChange={(e) => patch({ sortOrder: Math.max(0, Number(e.target.value) || 0) })}
                    className="num"
                  />
                )}
              </Field>
            </div>

            <fieldset>
              <legend className={cx("mb-2 text-sm font-medium", gu)}>{t("offers.fieldIcon")}</legend>
              <div className="flex flex-wrap gap-2" role="radiogroup">
                {STAMP_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    role="radio"
                    aria-checked={draft.stampIcon === icon}
                    aria-label={icon}
                    onClick={() => patch({ stampIcon: icon })}
                    className={cx(
                      "inline-flex size-12 items-center justify-center rounded-xl border transition-colors",
                      draft.stampIcon === icon ? "border-accent bg-accent text-accent-ink" : "border-line bg-card text-stone hover:border-line-strong",
                    )}
                  >
                    <StampIcon name={icon} className="size-5" />
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className={cx("mb-2 text-sm font-medium", gu)}>{t("offers.fieldAccent")}</legend>
              <AccentPicker value={accent} onChange={setAccent} label={t("offers.fieldAccent")} />
            </fieldset>

            <fieldset>
              <legend className={cx("mb-2 text-sm font-medium", gu)}>
                {t("offers.fieldBanner")} <span className="font-normal text-muted">({t("common.optional")})</span>
              </legend>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  id="banner-file"
                  onChange={(e) => void onBanner(e.target.files?.[0])}
                />
                <Button variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                  <ImagePlus className="size-4" aria-hidden />
                  <span className={gu}>{t("offers.uploadBanner")}</span>
                </Button>
                {draft.bannerUrl ? (
                  <Button variant="ghost" onClick={() => patch({ bannerUrl: "" })}>
                    <span className={gu}>{t("offers.removeBanner")}</span>
                  </Button>
                ) : null}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-3">
              <legend className={cx("mb-2 text-sm font-medium", gu)}>{t("offers.rewards")}</legend>
              {draft.rewards.map((r) => (
                <div key={r.key} className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-card p-4 sm:grid-cols-[110px_minmax(0,1fr)_auto]">
                  <Field label={t("offers.rewardAt")}>
                    {(id) => (
                      <Input
                        id={id}
                        type="number"
                        min={1}
                        max={draft.totalStamps}
                        value={r.stampsRequired}
                        onChange={(e) =>
                          patchReward(r.key, { stampsRequired: Math.min(draft.totalStamps, Math.max(1, Number(e.target.value) || 1)) })
                        }
                        className="num"
                      />
                    )}
                  </Field>
                  <div className="flex flex-col gap-3">
                    <Field label={t("offers.rewardTitle")}>
                      {(id) => (
                        <Input id={id} value={r.rewardTitle} onChange={(e) => patchReward(r.key, { rewardTitle: e.target.value })} required maxLength={120} />
                      )}
                    </Field>
                    <Field label={t("offers.rewardNote")} optional={t("common.optional")}>
                      {(id) => (
                        <Input id={id} value={r.rewardNote} onChange={(e) => patchReward(r.key, { rewardNote: e.target.value })} maxLength={200} />
                      )}
                    </Field>
                  </div>
                  <div className="flex items-start sm:pt-7">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-11 w-11 px-0"
                      aria-label={t("common.remove")}
                      disabled={draft.rewards.length <= 1}
                      onClick={() => patch({ rewards: draft.rewards.filter((x) => x.key !== r.key) })}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
              ))}
              <Button
                variant="secondary"
                className="self-start"
                disabled={draft.rewards.length >= 10}
                onClick={() =>
                  patch({
                    rewards: [
                      ...draft.rewards,
                      {
                        key: newKey(),
                        stampsRequired: Math.max(1, Math.min(draft.totalStamps, Math.ceil(draft.totalStamps / 2))),
                        rewardTitle: "",
                        rewardNote: "",
                      },
                    ],
                  })
                }
              >
                <Plus className="size-4" aria-hidden />
                <span className={gu}>{t("offers.addReward")}</span>
              </Button>
            </fieldset>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-line bg-card px-4 py-3">
              <span className={cx("text-[15px]", gu)}>{t("offers.fieldActive")}</span>
              <Switch checked={draft.isActive} onChange={(v) => patch({ isActive: v })} label={t("offers.fieldActive")} />
            </label>

            {error ? <Notice tone="error">{error}</Notice> : null}

            <div className="flex gap-3">
              <Button type="submit" size="lg" loading={saving}>
                <span className={gu}>{draft.id ? t("common.save") : t("offers.create")}</span>
              </Button>
              <Button variant="ghost" size="lg" onClick={() => setDraft(null)}>
                <span className={gu}>{t("common.cancel")}</span>
              </Button>
            </div>
          </form>

          {preview ? (
            <aside className="lg:sticky lg:top-10 lg:self-start" aria-label={t("offers.preview")}>
              <p className={cx("mb-3 text-sm font-medium text-stone", gu)}>{t("offers.preview")}</p>
              <div className="mx-auto w-full max-w-[380px] rounded-[32px] border border-line-strong bg-paper p-4 shadow-[0_18px_40px_-28px_rgba(24,24,27,0.45)]">
                <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-line-strong" aria-hidden />
                <StampCard
                  compact
                  offer={preview}
                  card={{ offerId: "preview", currentStamps: previewStamps, completedCycles: 0, redeemedRewardIds: [] }}
                >
                  <div className="flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-base font-medium text-accent-ink">
                    <span className={gu}>{t("card.claim")}</span>
                  </div>
                </StampCard>
              </div>
            </aside>
          ) : null}
        </div>
      )}
    </div>
  );
}
