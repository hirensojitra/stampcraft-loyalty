// Billing rules shared by server and browser. No database access here.

export type SubscriptionStatus =
  | "unmanaged" // no plan, trial or paid-until date: never reminded, never locked
  | "trial"
  | "active"
  | "due_soon" // paid, renewal within the notice window
  | "grace" // past the end date, still inside the grace period
  | "overdue"; // past the grace period

export interface SubscriptionState {
  status: SubscriptionStatus;
  /** End of the trial or paid period, whichever is later. */
  endsAt: string | null;
  /** Whole days until endsAt (negative once past it). */
  daysLeft: number | null;
  /** Last day of the grace period, when past endsAt. */
  graceEndsAt: string | null;
  /** True when owners can no longer change settings. Counter and customer cards keep working. */
  locked: boolean;
}

export interface BillingRules {
  graceDays: number;
  renewalNoticeDays: number;
  lockAfterGrace: boolean;
}

const DAY = 24 * 3600 * 1000;

export function subscriptionState(
  shop: { planId: string | null; trialEndsAt: Date | string | null; paidUntil: Date | string | null },
  rules: BillingRules,
  now: Date = new Date(),
): SubscriptionState {
  const trial = shop.trialEndsAt ? new Date(shop.trialEndsAt) : null;
  const paid = shop.paidUntil ? new Date(shop.paidUntil) : null;
  if (!trial && !paid) {
    return { status: "unmanaged", endsAt: null, daysLeft: null, graceEndsAt: null, locked: false };
  }
  const end = new Date(Math.max(trial?.getTime() ?? 0, paid?.getTime() ?? 0));
  // Calendar days in India, so "ends in 3 days" means three dates from today.
  const indiaDay = (t: number) => Math.floor((t + 5.5 * 3600 * 1000) / DAY);
  const daysLeft = indiaDay(end.getTime()) - indiaDay(now.getTime());
  const base = { endsAt: end.toISOString(), daysLeft, graceEndsAt: null, locked: false };
  if (end.getTime() >= now.getTime()) {
    const onTrial = !paid || paid.getTime() < now.getTime();
    if (onTrial) return { ...base, status: "trial" };
    return { ...base, status: daysLeft <= rules.renewalNoticeDays ? "due_soon" : "active" };
  }
  const graceEnd = new Date(end.getTime() + rules.graceDays * DAY);
  if (graceEnd.getTime() >= now.getTime()) {
    return { ...base, status: "grace", graceEndsAt: graceEnd.toISOString() };
  }
  return { ...base, status: "overdue", graceEndsAt: graceEnd.toISOString(), locked: rules.lockAfterGrace };
}

export const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  unmanaged: "No plan",
  trial: "Trial",
  active: "Paid",
  due_soon: "Renewal due",
  grace: "In grace period",
  overdue: "Overdue",
};

export function formatINR(amount: number): string {
  return "₹" + Math.round(amount).toLocaleString("en-IN");
}

export function formatMoney(amount: number): string {
  return "₹" + amount.toLocaleString("en-IN", { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

/** Adds whole months, keeping the day of month where possible (31 Jan + 1 month = 28/29 Feb). */
/** End of the day (23:59:59) in India, `days` from today. */
export function endOfIndiaDay(days: number, now: Date = new Date()): Date {
  const ist = 5.5 * 3600 * 1000;
  const dayStart = Math.floor((now.getTime() + ist) / DAY) * DAY - ist;
  return new Date(dayStart + (days + 1) * DAY - 1000);
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

export const PAYMENT_METHODS = ["UPI", "CASH", "BANK", "OTHER"] as const;
export const METHOD_LABEL: Record<(typeof PAYMENT_METHODS)[number], string> = {
  UPI: "UPI",
  CASH: "Cash",
  BANK: "Bank transfer",
  OTHER: "Other",
};

export interface SetupStep {
  key: "logo" | "offer" | "rewardImages" | "standee" | "firstStamp" | "firstReward";
  done: boolean;
}

export const SETUP_LABEL: Record<SetupStep["key"], string> = {
  logo: "Logo added",
  offer: "Offer live",
  rewardImages: "Reward photos",
  standee: "Standee printed",
  firstStamp: "First stamp",
  firstReward: "First reward",
};

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    // Keep spreadsheet apps from running cell text as a formula.
    const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
