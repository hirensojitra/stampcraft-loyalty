"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import { api } from "@/lib/api-client";
import { METHOD_LABEL, downloadCsv, formatINR, type PAYMENT_METHODS } from "@/lib/billing-shared";
import { cx } from "../ui";
import { CsvButton, PageHeader, Pill, SearchBox, Select, Stat, TD, TH, day } from "./kit";

interface Row {
  id: string;
  receiptNo: number;
  amount: number;
  method: (typeof PAYMENT_METHODS)[number];
  reference: string | null;
  paidAt: string;
  periodStart: string;
  periodEnd: string;
  planName: string | null;
  recordedBy: string | null;
  voidedAt: string | null;
  shop: { id: string; name: string };
}

const monthKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export function Payments() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState("");
  const [method, setMethod] = useState("");

  useEffect(() => {
    api<{ payments: Row[] }>("/api/super/payments")
      .then((r) => setRows(r.payments))
      .catch(() => setRows([]));
  }, []);

  const months = useMemo(() => [...new Set((rows ?? []).map((r) => monthKey(r.paidAt)))], [rows]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (!month || monthKey(r.paidAt) === month) &&
        (!method || r.method === method) &&
        (!q || r.shop.name.toLowerCase().includes(q) || String(r.receiptNo).includes(q) || (r.reference ?? "").toLowerCase().includes(q)),
    );
  }, [rows, query, month, method]);
  const counted = visible.filter((r) => !r.voidedAt);
  const total = counted.reduce((n, r) => n + r.amount, 0);
  const thisMonth = (rows ?? []).filter((r) => !r.voidedAt && monthKey(r.paidAt) === monthKey(new Date().toISOString())).reduce((n, r) => n + r.amount, 0);
  const year = new Date().getFullYear();
  const thisYear = (rows ?? []).filter((r) => !r.voidedAt && new Date(r.paidAt).getFullYear() === year).reduce((n, r) => n + r.amount, 0);

  const monthLabel = (k: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(`${k}-01T00:00:00`));

  return (
    <>
      <PageHeader title="Payments" subtitle="Every payment recorded, with its receipt. Record a payment from the shop's page." />
      <div className="mb-5 grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
        <Stat label="This month" value={formatINR(thisMonth)} />
        <Stat label={`In ${year}`} value={formatINR(thisYear)} />
        <Stat label="Shown below" value={formatINR(total)} hint={`${counted.length} payment${counted.length === 1 ? "" : "s"}`} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Search shop, receipt or reference" label="Search payments" />
        <Select value={month} onChange={setMonth} label="Month" options={[["", "Any month"], ...months.map((m) => [m, monthLabel(m)] as [string, string])]} className="w-full min-[480px]:w-44" />
        <Select
          value={method}
          onChange={setMethod}
          label="Paid by"
          options={[["", "Any method"], ...Object.entries(METHOD_LABEL)]}
          className="w-full min-[480px]:w-40"
        />
        <CsvButton
          disabled={!visible.length}
          onClick={() =>
            downloadCsv(`stampcraft-payments-${new Date().toISOString().slice(0, 10)}.csv`, [
              ["Receipt", "Date paid", "Shop", "Plan", "Amount", "Method", "Reference", "Period from", "Period to", "Recorded by", "Cancelled"],
              ...visible.map((r) => [
                r.receiptNo,
                r.paidAt.slice(0, 10),
                r.shop.name,
                r.planName,
                r.amount,
                METHOD_LABEL[r.method],
                r.reference,
                r.periodStart.slice(0, 10),
                r.periodEnd.slice(0, 10),
                r.recordedBy,
                r.voidedAt ? r.voidedAt.slice(0, 10) : "",
              ]),
            ])
          }
        />
      </div>
      <div className="overflow-x-auto rounded-[var(--radius-ticket)] border border-line bg-card">
        <table className="w-full min-w-[720px] border-collapse text-[15px]">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={TH}>Receipt</th>
              <th scope="col" className={TH}>Shop</th>
              <th scope="col" className={cx(TH, "text-right")}>Amount</th>
              <th scope="col" className={TH}>Paid</th>
              <th scope="col" className={TH}>Covers</th>
            </tr>
          </thead>
          <tbody>
            {rows === null ? (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-stone">Loading…</td>
              </tr>
            ) : !visible.length ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-stone">{rows.length ? "No payments match." : "No payments recorded yet."}</td>
              </tr>
            ) : (
              visible.map((r) => (
                <tr key={r.id} className={cx("border-b border-line last:border-0", r.voidedAt && "text-muted")}>
                  <td className={TD}>
                    <a href={`/receipt/${r.id}`} target="_blank" rel="noopener noreferrer" className="num inline-flex items-center gap-1.5 font-medium hover:underline">
                      <FileText className="size-4 text-stone" aria-hidden />#{r.receiptNo}
                    </a>
                    {r.voidedAt ? <span className="ml-2"><Pill tone="bad">Cancelled</Pill></span> : null}
                  </td>
                  <td className={TD}>
                    <Link href={`/super-admin/shops/${r.shop.id}`} className="hover:underline">
                      {r.shop.name}
                    </Link>
                    {r.planName ? <p className="text-sm text-stone">{r.planName}</p> : null}
                  </td>
                  <td className={cx(TD, "num text-right font-medium", r.voidedAt && "line-through")}>{formatINR(r.amount)}</td>
                  <td className={cx(TD, "text-sm")}>
                    {day(r.paidAt)}
                    <p className="text-stone">
                      {METHOD_LABEL[r.method]}
                      {r.reference ? ` · ${r.reference}` : ""}
                    </p>
                  </td>
                  <td className={cx(TD, "num text-sm text-stone")}>
                    {day(r.periodStart)} – {day(r.periodEnd)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
