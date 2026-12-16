"use client";

import { Download, Search } from "lucide-react";
import type { SubscriptionStatus } from "@/lib/billing-shared";
import { STATUS_LABEL } from "@/lib/billing-shared";
import { cx } from "../ui";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold tracking-tight sm:text-[30px]">{title}</h1>
        {subtitle ? <p className="mt-1 text-[15px] text-stone">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx("min-w-0 rounded-[var(--radius-ticket)] border border-line bg-card", className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-[16px] font-semibold">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "good" | "warn" | "bad";
  href?: string;
}) {
  const body = (
    <>
      <p className="text-sm text-stone">{label}</p>
      <p
        className={cx(
          "num mt-1.5 text-[26px] font-semibold leading-none tracking-tight",
          tone === "bad" && "text-decline",
          tone === "warn" && "text-[#9a5b0b]",
          tone === "good" && "text-approve",
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-xs text-stone">{hint}</p> : null}
    </>
  );
  const cls = "block min-w-0 rounded-2xl border border-line bg-card px-4 py-4 sm:px-5";
  return href ? (
    <a href={href} className={cx(cls, "transition-colors hover:border-line-strong")}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const STATUS_TONE: Record<SubscriptionStatus, string> = {
  unmanaged: "bg-paper text-stone border-line",
  trial: "bg-[#eef3fb] text-[#29507f] border-[#d6e2f2]",
  active: "bg-approve-soft text-approve border-[#cfe2d7]",
  due_soon: "bg-warn-soft text-[#7a4a0c] border-[#efdcb8]",
  grace: "bg-warn-soft text-[#7a4a0c] border-[#efdcb8]",
  overdue: "bg-decline-soft text-decline border-[#efcfca]",
};

export function StatusPill({ status, children }: { status: SubscriptionStatus; children?: React.ReactNode }) {
  return (
    <span className={cx("inline-flex h-6 items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-medium", STATUS_TONE[status])}>
      {children ?? STATUS_LABEL[status]}
    </span>
  );
}

export function Pill({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "bad" | "info"; children: React.ReactNode }) {
  const tones = {
    neutral: "bg-paper text-stone border-line",
    good: "bg-approve-soft text-approve border-[#cfe2d7]",
    warn: "bg-warn-soft text-[#7a4a0c] border-[#efdcb8]",
    bad: "bg-decline-soft text-decline border-[#efcfca]",
    info: "bg-[#eef3fb] text-[#29507f] border-[#d6e2f2]",
  };
  return <span className={cx("inline-flex h-6 items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="relative block min-w-0 flex-1 basis-56">
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-xl border border-line bg-card pl-10 pr-3.5 text-[15px] placeholder:text-muted hover:border-line-strong focus:border-ink focus:outline-none"
      />
    </label>
  );
}

export function Select({
  value,
  onChange,
  label,
  options,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  options: [string, string][];
  className?: string;
}) {
  return (
    <label className={cx("block", className)}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-line bg-card px-3 text-[15px] hover:border-line-strong focus:border-ink focus:outline-none"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CsvButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-card px-4 text-[15px] font-medium hover:border-line-strong disabled:opacity-50"
    >
      <Download className="size-4" aria-hidden />
      CSV
    </button>
  );
}

export const day = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)) : "";

export const shortDay = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(iso)) : "";

/** yyyy-mm-dd in India time, for date inputs. */
export const inputDate = (d: Date | string | null | undefined) => {
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
  return parts;
};

export function relative(iso: string | null | undefined) {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / (24 * 3600 * 1000));
  if (days <= 0) {
    const hours = Math.floor(diff / 3600000);
    return hours <= 0 ? "just now" : `${hours}h ago`;
  }
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return day(iso);
}

export const TH = "px-4 py-3 text-left text-sm font-medium text-stone first:pl-5 last:pr-5";
export const TD = "px-4 py-3 align-top first:pl-5 last:pr-5";
