"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import {
  MAX_INSTANT_AMOUNT,
  MAX_WAIT_HOURS,
  STAMP_RULE_PRESETS,
  type StampRuleValues,
  describeRule,
  sameRule,
} from "@/lib/stamp-rules";
import { useI18n } from "../i18n-provider";
import { Button, Field, Input, cx, useToast } from "../ui";

export interface SavedRule extends StampRuleValues {
  id: string;
  name: string;
}

/**
 * Stamp rule for one offer: pick a ready-made rule or one of the shop's own, or set the
 * values by hand and save them as a new rule to reuse on other offers.
 */
export function StampRulePicker({
  value,
  onChange,
  savedRules,
  onSavedRulesChange,
}: {
  value: StampRuleValues;
  onChange: (next: StampRuleValues) => void;
  savedRules: SavedRule[];
  onSavedRulesChange: (next: SavedRule[]) => void;
}) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [instantText, setInstantText] = useState(value.instantAmount != null ? String(value.instantAmount) : "");
  const [waitText, setWaitText] = useState(String(value.waitHours));

  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));

  const matchesPreset = STAMP_RULE_PRESETS.some((p) => sameRule(p, value));
  const matchesSaved = savedRules.some((r) => sameRule(r, value));

  function choose(next: StampRuleValues) {
    onChange({ waitHours: next.waitHours, instantAmount: next.instantAmount ?? null });
    setWaitText(String(next.waitHours));
    setInstantText(next.instantAmount != null ? String(next.instantAmount) : "");
    setNaming(false);
  }

  function setWait(text: string) {
    const clean = text.replace(/[^\d]/g, "").slice(0, 3);
    setWaitText(clean);
    const waitHours = Math.min(MAX_WAIT_HOURS, Number(clean) || 0);
    // With no wait there is nothing to skip.
    if (waitHours === 0) setInstantText("");
    onChange({ waitHours, instantAmount: waitHours === 0 ? null : value.instantAmount });
  }

  function setInstant(text: string) {
    const clean = text.replace(/[^\d]/g, "").slice(0, 8);
    setInstantText(clean);
    const n = Number(clean);
    onChange({ ...value, instantAmount: clean && n > 0 ? Math.min(MAX_INSTANT_AMOUNT, n) : null });
  }

  async function saveRule() {
    setSaving(true);
    try {
      const res = await api<{ rule: SavedRule }>("/api/merchant/stamp-rules", {
        body: { name: name.trim(), waitHours: value.waitHours, instantAmount: value.instantAmount },
      });
      onSavedRulesChange([...savedRules, res.rule]);
      setNaming(false);
      setName("");
      toast(t("rule.saved"), "success");
    } catch (err) {
      toast(describe(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function removeRule(rule: SavedRule) {
    try {
      await api(`/api/merchant/stamp-rules/${rule.id}`, { method: "DELETE" });
      onSavedRulesChange(savedRules.filter((r) => r.id !== rule.id));
      toast(t("rule.deleted"), "success");
    } catch (err) {
      toast(describe(err), "error");
    }
  }

  const chip = (key: string, label: string, rule: StampRuleValues, onRemove?: () => void) => {
    const selected = sameRule(rule, value);
    return (
      <div key={key} className="relative">
        <button
          type="button"
          role="radio"
          aria-checked={selected}
          onClick={() => choose(rule)}
          className={cx(
            "flex h-full w-full flex-col items-start gap-0.5 rounded-xl border px-3.5 py-3 text-left transition-colors",
            onRemove && "pr-10",
            selected ? "border-accent bg-accent/[0.08] ring-1 ring-accent" : "border-line bg-card hover:border-line-strong",
          )}
        >
          <span className="flex items-center gap-1.5 text-[15px] font-medium text-ink">
            {selected ? <Check className="size-4 shrink-0 text-accent" aria-hidden /> : null}
            <span className={gu}>{label}</span>
          </span>
          {describeRule(t, rule).map((line) => (
            <span key={line} className={cx("text-xs leading-snug text-stone", gu)}>
              {line}
            </span>
          ))}
        </button>
        {onRemove ? (
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("rule.delete", { name: label })}
            className="absolute right-1.5 top-1.5 inline-flex size-8 items-center justify-center rounded-full text-stone hover:bg-paper hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
    );
  };

  return (
    <fieldset className="flex flex-col gap-4 rounded-xl border border-line bg-paper/60 p-4">
      <legend className={cx("px-1 text-sm font-medium", gu)}>{t("rule.title")}</legend>
      <p className={cx("-mt-2 text-sm text-stone", gu)}>{t("rule.hint")}</p>

      <div>
        <p className={cx("mb-2 text-xs font-semibold uppercase tracking-wide text-stone", gu)}>{t("rule.readyMade")}</p>
        <div role="radiogroup" aria-label={t("rule.readyMade")} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {STAMP_RULE_PRESETS.map((p) => chip(p.id, t(p.nameKey as Parameters<typeof t>[0]), p))}
        </div>
      </div>

      {savedRules.length > 0 ? (
        <div>
          <p className={cx("mb-2 text-xs font-semibold uppercase tracking-wide text-stone", gu)}>{t("rule.yours")}</p>
          <div role="radiogroup" aria-label={t("rule.yours")} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {savedRules.map((r) => chip(r.id, r.name, r, () => void removeRule(r)))}
          </div>
        </div>
      ) : null}

      <div>
        <p className={cx("mb-2 text-xs font-semibold uppercase tracking-wide text-stone", gu)}>
          {t("rule.custom")}
          {!matchesPreset && !matchesSaved ? <Check className="ml-1 inline size-3.5 text-accent" aria-hidden /> : null}
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("rule.waitHours")} hint={t("rule.waitHint")}>
            {(id) => <Input id={id} inputMode="numeric" className="num" value={waitText} onChange={(e) => setWait(e.target.value)} />}
          </Field>
          <Field label={t("rule.instant")} hint={t("rule.instantHint")} optional={t("common.optional")}>
            {(id) => (
              <Input
                id={id}
                inputMode="numeric"
                className="num"
                placeholder="—"
                value={instantText}
                disabled={value.waitHours === 0}
                onChange={(e) => setInstant(e.target.value)}
              />
            )}
          </Field>
        </div>
      </div>

      {!matchesPreset && !matchesSaved ? (
        naming ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Field label={t("rule.name")} className="flex-1">
              {(id) => (
                <Input
                  id={id}
                  autoFocus
                  value={name}
                  maxLength={60}
                  placeholder={t("rule.namePlaceholder")}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (name.trim().length >= 2) void saveRule();
                    }
                  }}
                />
              )}
            </Field>
            <div className="flex gap-2">
              <Button type="button" loading={saving} disabled={name.trim().length < 2} onClick={() => void saveRule()}>
                <span className={gu}>{t("common.save")}</span>
              </Button>
              <Button type="button" variant="ghost" onClick={() => setNaming(false)}>
                <span className={gu}>{t("common.cancel")}</span>
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="secondary" className="self-start" onClick={() => setNaming(true)}>
            <Plus className="size-4" aria-hidden />
            <span className={gu}>{t("rule.saveAs")}</span>
          </Button>
        )
      ) : null}
    </fieldset>
  );
}
