"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { downloadCsv } from "@/lib/billing-shared";
import { CsvButton, PageHeader, SearchBox, Select, TD, TH } from "./kit";

interface Action {
  id: string;
  actorName: string;
  action: string;
  shopId: string | null;
  shopName: string | null;
  summary: string;
  createdAt: string;
}

const AREAS: [string, string][] = [
  ["", "Everything"],
  ["shop.", "Shops"],
  ["payment.", "Payments"],
  ["plan.", "Plans"],
  ["user.", "People and passwords"],
  ["lead.", "Leads"],
  ["whatsapp.", "WhatsApp"],
  ["settings.", "Settings"],
  ["announcement.", "Notices"],
];

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function ActionLog() {
  const [rows, setRows] = useState<Action[] | null>(null);
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  useEffect(() => {
    api<{ actions: Action[] }>("/api/super/log")
      .then((r) => setRows(r.actions))
      .catch(() => setRows([]));
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) => (!area || r.action.startsWith(area)) && (!q || r.summary.toLowerCase().includes(q) || r.actorName.toLowerCase().includes(q) || (r.shopName ?? "").toLowerCase().includes(q)),
    );
  }, [rows, query, area]);

  return (
    <>
      <PageHeader title="Action log" subtitle="Every change made by a super admin, newest first. The last 500 are shown." />
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Search changes, people or shops" label="Search the log" />
        <Select value={area} onChange={setArea} label="Area" options={AREAS} className="w-full min-[480px]:w-52" />
        <CsvButton
          disabled={!visible.length}
          onClick={() =>
            downloadCsv(`stampcraft-action-log-${new Date().toISOString().slice(0, 10)}.csv`, [
              ["When", "Who", "Action", "Shop", "What changed"],
              ...visible.map((r) => [r.createdAt, r.actorName, r.action, r.shopName, r.summary]),
            ])
          }
        />
      </div>
      <div className="overflow-x-auto rounded-[var(--radius-ticket)] border border-line bg-card">
        <table className="w-full min-w-[640px] border-collapse text-[15px]">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={TH}>When</th>
              <th scope="col" className={TH}>Who</th>
              <th scope="col" className={TH}>What changed</th>
            </tr>
          </thead>
          <tbody>
            {rows === null ? (
              <tr>
                <td colSpan={3} className="px-5 py-10 text-center text-stone">Loading…</td>
              </tr>
            ) : !visible.length ? (
              <tr>
                <td colSpan={3} className="px-5 py-12 text-center text-stone">{rows.length ? "Nothing matches." : "No changes recorded yet."}</td>
              </tr>
            ) : (
              visible.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className={`${TD} num whitespace-nowrap text-sm text-stone`}>{when(r.createdAt)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{r.actorName}</td>
                  <td className={TD}>
                    {r.summary}
                    {r.shopId && r.shopName ? (
                      <Link href={`/super-admin/shops/${r.shopId}`} className="ml-2 text-sm text-stone underline-offset-4 hover:text-ink hover:underline">
                        {r.shopName}
                      </Link>
                    ) : null}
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
