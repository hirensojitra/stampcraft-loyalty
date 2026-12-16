import { z } from "zod";

/**
 * Stamp rules: how often a customer can collect a stamp on one offer.
 *
 * - waitHours: hours between stamps (0 = every visit).
 * - instantAmount: optional bill amount in ₹. A bill MORE than this skips the wait,
 *   so the customer can collect the next stamp straight away.
 */
export interface StampRuleValues {
  waitHours: number;
  instantAmount: number | null;
}

export interface StampRulePreset extends StampRuleValues {
  id: string;
  /** i18n key for the name. */
  nameKey: string;
}

/** Ready-made rules every shop can pick from. */
export const STAMP_RULE_PRESETS: StampRulePreset[] = [
  { id: "every-visit", nameKey: "rule.preset.everyVisit", waitHours: 0, instantAmount: null },
  { id: "4h", nameKey: "rule.preset.4h", waitHours: 4, instantAmount: null },
  { id: "12h", nameKey: "rule.preset.12h", waitHours: 12, instantAmount: null },
  { id: "daily", nameKey: "rule.preset.daily", waitHours: 24, instantAmount: null },
  { id: "daily-1000", nameKey: "rule.preset.daily1000", waitHours: 24, instantAmount: 1000 },
  { id: "weekly", nameKey: "rule.preset.weekly", waitHours: 168, instantAmount: null },
  { id: "weekly-2000", nameKey: "rule.preset.weekly2000", waitHours: 168, instantAmount: 2000 },
];

export const MAX_WAIT_HOURS = 720;
export const MAX_INSTANT_AMOUNT = 10_000_000;

export const waitHoursInput = z.number().int().min(0, "Wait can't be negative").max(MAX_WAIT_HOURS, "At most 720 hours (30 days)");
export const instantAmountInput = z.number().int().min(1, "Use at least ₹1").max(MAX_INSTANT_AMOUNT).nullable();

export const stampRuleInput = z.object({
  name: z.string().trim().min(2, "Name is too short").max(60),
  waitHours: waitHoursInput,
  instantAmount: instantAmountInput.optional(),
});

/** The rule an offer uses: its own values, or the shop's old cooldown for offers saved before rules. */
export function offerRule(
  offer: { waitHours: number | null; instantAmount: number | null },
  shopCooldownHours: number,
): StampRuleValues {
  return { waitHours: offer.waitHours ?? shopCooldownHours, instantAmount: offer.instantAmount };
}

/** True when this bill is big enough to skip the wait before the next stamp. */
export function skipsWait(rule: StampRuleValues, billAmount: number | null | undefined): boolean {
  return rule.instantAmount != null && billAmount != null && billAmount > rule.instantAmount;
}

export const sameRule = (a: StampRuleValues, b: StampRuleValues) =>
  a.waitHours === b.waitHours && (a.instantAmount ?? null) === (b.instantAmount ?? null);

export const formatRupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

type Translate = (key: import("./i18n").DictKey, vars?: Record<string, string | number>) => string;

/** "One stamp a day", "A stamp on every visit"… */
export function describeWait(t: Translate, waitHours: number): string {
  if (waitHours <= 0) return t("rule.everyVisit");
  if (waitHours === 168) return t("rule.everyWeek");
  if (waitHours % 24 === 0) return waitHours === 24 ? t("rule.everyDay") : t("rule.everyDays", { n: waitHours / 24 });
  return waitHours === 1 ? t("rule.everyHour") : t("rule.everyHours", { n: waitHours });
}

/** The full rule as short lines, for the owner's list and the customer's card. */
export function describeRule(t: Translate, rule: StampRuleValues): string[] {
  const lines = [describeWait(t, rule.waitHours)];
  if (rule.instantAmount != null && rule.waitHours > 0) lines.push(t("rule.instantLine", { amount: formatRupees(rule.instantAmount) }));
  return lines;
}
