"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Camera, Check, Gift, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import type { ScratchAdminView } from "@/lib/scratch-admin";
import { MAX_SCRATCH_EXPIRY_HOURS, SCRATCH_STYLES } from "@/lib/scratch-styles";
import { ScratchPreview } from "../scratch-preview";
import { useI18n } from "../i18n-provider";
import { Button, Field, Input, Notice, Sheet, Switch, cx, useToast } from "../ui";
import { useCroppedUpload } from "./image-crop";

type Prize = ScratchAdminView["prizes"][number];
type Draft = { id: string | null; title: string; titleGu: string; imageUrl: string | null; chance: string; stock: string; isActive: boolean };

const pct = (n: number) => `${Math.round(n * 100) / 100}%`;

export function ScratchAdmin({ initial }: { initial: ScratchAdminView }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [view, setView] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = view.settings;
  const [milestones, setMilestones] = useState(s.scratchMilestones.join(", "));
  const [limit, setLimit] = useState(String(s.scratchLimitCount));
  const [expiry, setExpiry] = useState(String(s.scratchExpiryHours));
  const crop = useCroppedUpload("reward");
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));
  const activeChance = view.prizes.filter((p) => p.isActive).reduce((sum, p) => sum + p.chance, 0);
  const loseChance = Math.max(0, 100 - activeChance);

  async function call(fn: () => Promise<ScratchAdminView>, done?: string) {
    setBusy(true);
    setError(null);
    try {
      setView(await fn());
      if (done) toast(done, "success");
      return true;
    } catch (err) {
      setError(describe(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const saveRules = (body: Record<string, unknown>) => call(() => api<ScratchAdminView>("/api/merchant/scratch", { method: "PATCH", body }), t("common.saved"));

  async function saveDraft() {
    if (!draft) return;
    const chance = Number(draft.chance);
    const stock = draft.stock.trim() ? Math.round(Number(draft.stock)) : null;
    if (!Number.isFinite(chance) || chance <= 0 || chance > 100) {
      setError(t("scratchAdmin.badChance"));
      return;
    }
    const body = { title: draft.title, titleGu: draft.titleGu || null, imageUrl: draft.imageUrl, chance, stock, isActive: draft.isActive };
    const ok = await call(() =>
      draft.id
        ? api<ScratchAdminView>(`/api/merchant/scratch/prizes/${draft.id}`, { method: "PATCH", body })
        : api<ScratchAdminView>("/api/merchant/scratch/prizes", { body }),
    );
    if (ok) setDraft(null);
  }

  async function onPhoto(file: File | undefined) {
    if (fileRef.current) fileRef.current.value = "";
    if (!file || !draft) return;
    setUploading(true);
    try {
      const url = await crop.start(file);
      if (url) setDraft((d) => (d ? { ...d, imageUrl: url } : d));
    } catch (err) {
      setError(describe(err));
    } finally {
      setUploading(false);
    }
  }

  const edit = (p: Prize) =>
    setDraft({ id: p.id, title: p.title, titleGu: p.titleGu ?? "", imageUrl: p.imageUrl, chance: String(p.chance), stock: p.stock != null ? String(p.stock) : "", isActive: p.isActive });

  const stats: { key: keyof ScratchAdminView["stats"]; label: string }[] = [
    { key: "given", label: t("scratchAdmin.stat.given") },
    { key: "scratched", label: t("scratchAdmin.stat.scratched") },
    { key: "won", label: t("scratchAdmin.stat.won") },
    { key: "lost", label: t("scratchAdmin.stat.lost") },
    { key: "expired", label: t("scratchAdmin.stat.expired") },
    { key: "redeemed", label: t("scratchAdmin.stat.redeemed") },
  ];

  return (
    <div>
      {crop.element}
      <h1 className={cx("text-2xl font-semibold tracking-tight", gu)}>{t("scratchAdmin.title")}</h1>
      <p className={cx("mt-1 text-sm text-stone", gu)}>{t("scratchAdmin.subtitle")}</p>

      {!s.scratchAllowed ? (
        <Notice tone="warn" className={cx("mt-5", gu)}>
          {t("modules.notInPlan")}
        </Notice>
      ) : !s.scratchEnabled || !s.stampEnabled ? (
        <Notice tone="warn" className={cx("mt-5", gu)}>
          {!s.stampEnabled ? t("modules.scratchNeedsStamp") : t("scratchAdmin.off")}{" "}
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

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(({ key, label }) => (
          <div key={key} className="ticket px-4 py-3">
            <dt className={cx("text-xs text-stone", gu)}>{label}</dt>
            <dd className="num mt-1 text-2xl font-semibold">{view.stats[key]}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className={cx("text-lg font-semibold", gu)}>{t("scratchAdmin.prizes")}</h2>
            <p className={cx("mt-0.5 text-sm text-stone", gu)}>{t("scratchAdmin.prizesHint")}</p>
          </div>
          <Button
            variant="primary"
            disabled={!s.scratchAllowed}
            onClick={() => setDraft({ id: null, title: "", titleGu: "", imageUrl: null, chance: String(Math.min(10, Math.max(1, Math.floor(loseChance)))), stock: "", isActive: true })}
          >
            <Plus className="size-4" aria-hidden />
            <span className={gu}>{t("scratchAdmin.addPrize")}</span>
          </Button>
        </div>

        <div className="mt-4" aria-label={t("scratchAdmin.odds")}>
          <div className="flex h-3 overflow-hidden rounded-full bg-black/[0.06]">
            {view.prizes
              .filter((p) => p.isActive)
              .map((p, i) => (
                <span key={p.id} style={{ width: `${p.chance}%`, opacity: 1 - (i % 4) * 0.18 }} className="h-full bg-accent" title={`${p.title} ${pct(p.chance)}`} />
              ))}
          </div>
          <p className={cx("num mt-1.5 text-xs text-stone", gu)}>{t("scratchAdmin.oddsLine", { win: pct(activeChance), lose: pct(loseChance) })}</p>
        </div>

        {view.prizes.length === 0 ? (
          <div className="ticket mt-4 flex flex-col items-center px-6 py-10 text-center">
            <Sparkles className="size-10 text-muted" aria-hidden />
            <p className={cx("mt-3 text-[17px] font-semibold", gu)}>{t("scratchAdmin.noPrizes")}</p>
            <p className={cx("mt-1 max-w-sm text-sm text-stone", gu)}>{t("scratchAdmin.noPrizesHint")}</p>
          </div>
        ) : (
          <ul className="ticket mt-4 divide-y divide-line overflow-hidden">
            {view.prizes.map((p) => (
              <li key={p.id} className={cx("flex items-center gap-3 px-4 py-3", !p.isActive && "opacity-60")}>
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                    <Gift className="size-5" aria-hidden />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{p.title}</p>
                  <p className={cx("num mt-0.5 flex flex-wrap gap-x-2 text-xs text-stone", gu)}>
                    <span className="font-semibold text-ink">{pct(p.chance)}</span>
                    <span>{p.stock == null ? t("scratchAdmin.unlimited") : p.stock === 0 ? <span className="font-semibold text-decline">{t("scratchAdmin.outOfStock")}</span> : t("scratchAdmin.left", { n: p.stock })}</span>
                    <span>{t("scratchAdmin.wonTimes", { n: p.won })}</span>
                  </p>
                </div>
                <Switch
                  checked={p.isActive}
                  disabled={busy}
                  label={t("scratchAdmin.active")}
                  onChange={(v) => void call(() => api<ScratchAdminView>(`/api/merchant/scratch/prizes/${p.id}`, { method: "PATCH", body: { isActive: v } }))}
                />
                <button type="button" aria-label={t("scratchAdmin.editPrize")} onClick={() => edit(p)} className="inline-flex size-9 items-center justify-center rounded-lg text-stone hover:bg-black/[0.05]">
                  <Pencil className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className={cx("text-lg font-semibold", gu)}>{t("scratchAdmin.rules")}</h2>
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-card px-4 py-3">
            <div>
              <p className={cx("text-[15px] font-medium", gu)}>{t("scratchAdmin.perVisit")}</p>
              <p className={cx("text-sm text-stone", gu)}>{t("scratchAdmin.perVisitHint")}</p>
            </div>
            <Switch checked={s.scratchPerVisit} disabled={busy} label={t("scratchAdmin.perVisit")} onChange={(v) => void saveRules({ scratchPerVisit: v })} />
          </div>

          {s.scratchPerVisit ? (
            <form
              className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card px-4 py-3"
              onSubmit={(e) => {
                e.preventDefault();
                void saveRules({ scratchLimitCount: Math.max(0, Math.round(Number(limit) || 0)), scratchLimitPeriod: s.scratchLimitPeriod });
              }}
            >
              <div className="min-w-0 flex-1 basis-56">
                <p className={cx("text-[15px] font-medium", gu)}>{t("scratchAdmin.limit")}</p>
                <p className={cx("text-sm text-stone", gu)}>{t("scratchAdmin.limitHint")}</p>
                <div className="mt-2 flex gap-2">
                  <Input type="number" min={0} max={50} inputMode="numeric" className="num w-24" value={limit} onChange={(e) => setLimit(e.target.value)} aria-label={t("scratchAdmin.limit")} />
                  <select
                    value={s.scratchLimitPeriod}
                    onChange={(e) => void saveRules({ scratchLimitPeriod: e.target.value })}
                    className={cx("h-12 rounded-xl border border-line bg-card px-3 text-[15px]", gu)}
                    aria-label={t("scratchAdmin.period")}
                  >
                    <option value="day">{t("scratchAdmin.perDay")}</option>
                    <option value="week">{t("scratchAdmin.perWeek")}</option>
                  </select>
                </div>
              </div>
              <Button type="submit" variant="secondary" disabled={busy}>
                <span className={gu}>{t("common.save")}</span>
              </Button>
            </form>
          ) : null}

          <form
            className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card px-4 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              const hours = Math.round(Number(expiry));
              if (!Number.isFinite(hours) || hours < 1 || hours > MAX_SCRATCH_EXPIRY_HOURS) {
                setError(t("scratchAdmin.badExpiry"));
                return;
              }
              void saveRules({ scratchExpiryHours: hours });
            }}
          >
            <div className="min-w-0 flex-1 basis-56">
              <p className={cx("text-[15px] font-medium", gu)}>{t("scratchAdmin.expiry")}</p>
              <p className={cx("text-sm text-stone", gu)}>{t("scratchAdmin.expiryHint")}</p>
              <Input
                type="number"
                min={1}
                max={MAX_SCRATCH_EXPIRY_HOURS}
                inputMode="numeric"
                className="num mt-2 w-28"
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
                aria-label={t("scratchAdmin.expiry")}
              />
            </div>
            <Button type="submit" variant="secondary" disabled={busy}>
              <span className={gu}>{t("common.save")}</span>
            </Button>
          </form>

          <form
            className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card px-4 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              const list = milestones
                .split(/[\s,]+/)
                .map((x) => Math.round(Number(x)))
                .filter((n) => Number.isFinite(n) && n >= 1 && n <= 200);
              setMilestones([...new Set(list)].sort((a, b) => a - b).join(", "));
              void saveRules({ scratchMilestones: list });
            }}
          >
            <div className="min-w-0 flex-1 basis-56">
              <p className={cx("text-[15px] font-medium", gu)}>{t("scratchAdmin.milestones")}</p>
              <p className={cx("text-sm text-stone", gu)}>{t("scratchAdmin.milestonesHint")}</p>
              <Input className="num mt-2" value={milestones} placeholder="5, 10" inputMode="numeric" onChange={(e) => setMilestones(e.target.value)} aria-label={t("scratchAdmin.milestones")} />
            </div>
            <Button type="submit" variant="secondary" disabled={busy}>
              <span className={gu}>{t("common.save")}</span>
            </Button>
          </form>
        </div>
      </section>

      <section className="mt-10">
        <h2 className={cx("text-lg font-semibold", gu)}>{t("scratchAdmin.look")}</h2>
        <p className={cx("mt-0.5 text-sm text-stone", gu)}>{t("scratchAdmin.lookHint")}</p>
        <div role="radiogroup" aria-label={t("scratchAdmin.look")} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {SCRATCH_STYLES.map((style) => {
            const selected = s.scratchStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={busy}
                onClick={() => !selected && void saveRules({ scratchStyle: style.id })}
                className={cx(
                  "flex flex-col gap-2 rounded-2xl border p-2 text-left transition-colors",
                  selected ? "border-accent bg-accent/[0.08] ring-1 ring-accent" : "border-line bg-card hover:border-line-strong",
                )}
              >
                <ScratchPreview styleId={style.id} label={t("scratch.scratchHere")} />
                <span className={cx("flex items-center gap-1.5 px-1 pb-0.5 text-sm font-medium", gu)}>
                  {selected ? <Check className="size-4 shrink-0 text-accent" aria-hidden /> : null}
                  {t(style.nameKey)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <Sheet open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? t("scratchAdmin.editPrize") : t("scratchAdmin.addPrize")} closeLabel={t("common.close")}>
        {draft ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveDraft();
            }}
          >
            <div className="flex items-center gap-3">
              {draft.imageUrl ? (
                <span className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={draft.imageUrl} alt="" className="size-20 rounded-xl object-cover" />
                  <button
                    type="button"
                    aria-label={t("menuAdmin.removePhoto")}
                    onClick={() => setDraft({ ...draft, imageUrl: null })}
                    className="absolute -right-2 -top-2 flex size-7 items-center justify-center rounded-full border border-line bg-card"
                  >
                    <X className="size-4" />
                  </button>
                </span>
              ) : null}
              <Button variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                <Camera className="size-4" aria-hidden />
                <span className={gu}>{draft.imageUrl ? t("menuAdmin.changePhoto") : t("menuAdmin.addPhoto")}</span>
              </Button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0])} />
            </div>
            <Field label={t("scratchAdmin.prizeName")}>
              {(id) => <Input id={id} value={draft.title} maxLength={80} required placeholder={t("scratchAdmin.prizePlaceholder")} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />}
            </Field>
            <Field label={t("menuAdmin.nameGu")} optional={t("common.optional")}>
              {(id) => <Input id={id} value={draft.titleGu} maxLength={80} className="font-gu" onChange={(e) => setDraft({ ...draft, titleGu: e.target.value })} />}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t("scratchAdmin.chance")} hint={t("scratchAdmin.chanceHint", { left: pct(Math.max(0, 100 - activeChance + (draft.id && draft.isActive ? (view.prizes.find((p) => p.id === draft.id)?.chance ?? 0) : 0))) })}>
                {(id) => (
                  <Input id={id} type="number" min={0.01} max={100} step={0.01} inputMode="decimal" required className="num" value={draft.chance} onChange={(e) => setDraft({ ...draft, chance: e.target.value })} />
                )}
              </Field>
              <Field label={t("scratchAdmin.stock")} hint={t("scratchAdmin.stockHint")} optional={t("common.optional")}>
                {(id) => <Input id={id} type="number" min={0} inputMode="numeric" className="num" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} />}
              </Field>
            </div>
            <label className="flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
              <span className={cx("text-[15px]", gu)}>{t("scratchAdmin.active")}</span>
              <Switch checked={draft.isActive} label={t("scratchAdmin.active")} onChange={(v) => setDraft({ ...draft, isActive: v })} />
            </label>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Button type="submit" variant="primary" block loading={busy}>
              <span className={gu}>{t("common.save")}</span>
            </Button>
            {draft.id ? (
              <Button
                variant="decline"
                block
                disabled={busy}
                onClick={() => {
                  if (window.confirm(t("scratchAdmin.deleteConfirm", { name: draft.title })))
                    void call(() => api<ScratchAdminView>(`/api/merchant/scratch/prizes/${draft.id}`, { method: "DELETE" }), t("menuAdmin.deleted")).then((ok) => ok && setDraft(null));
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                <span className={gu}>{t("scratchAdmin.deletePrize")}</span>
              </Button>
            ) : null}
          </form>
        ) : null}
      </Sheet>
    </div>
  );
}
