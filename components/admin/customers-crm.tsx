"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Download, MessageCircle, Search } from "lucide-react";
import { api } from "@/lib/api-client";
import { formatPhone, waLink } from "@/lib/phone";
import type { DictKey } from "@/lib/i18n";
import { useI18n } from "../i18n-provider";
import { Input, Notice, cx } from "../ui";

interface Row {
  id: string;
  name: string;
  phone: string;
  verified: boolean;
  totalVisits: number;
  lastVisitAt: string | null;
  createdAt: string;
}

interface Stats {
  todayScans: number;
  verifiedCustomers: number;
  repeatRate: number;
  rewardsRedeemed: number;
}

const FILTERS: { value: string; key: DictKey }[] = [
  { value: "all", key: "crm.filterAll" },
  { value: "repeat", key: "crm.filterRepeat" },
  { value: "new", key: "crm.filterNew" },
  { value: "lapsed", key: "crm.filterLapsed" },
];

export function CustomersCrm({ shopName }: { shopName: string }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";

  const [stats, setStats] = useState<Stats | null>(null);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; pageSize: number; customers: Row[] } | null>(null);
  const [error, setError] = useState(false);

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat(lang === "gu" ? "gu-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" }),
    [lang],
  );

  useEffect(() => {
    api<Stats>("/api/merchant/stats").then(setStats).catch(() => setStats(null));
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [debounced, filter]);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    const params = new URLSearchParams({ q: debounced, filter, page: String(page) });
    api<{ total: number; pageSize: number; customers: Row[] }>(`/api/merchant/customers?${params}`)
      .then((res) => !cancelled && setData(res))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [debounced, filter, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const exportHref = `/api/merchant/customers/export?${new URLSearchParams({ q: debounced, filter })}`;

  const kpis: { key: DictKey; value: string }[] = [
    { key: "crm.kpiToday", value: stats ? String(stats.todayScans) : "–" },
    { key: "crm.kpiVerified", value: stats ? stats.verifiedCustomers.toLocaleString("en-IN") : "–" },
    { key: "crm.kpiRepeat", value: stats ? `${stats.repeatRate}%` : "–" },
    { key: "crm.kpiRedeemed", value: stats ? stats.rewardsRedeemed.toLocaleString("en-IN") : "–" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={cx("text-2xl font-semibold tracking-tight", gu)}>{t("crm.title")}</h1>
        <a
          href={exportHref}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-card px-4 text-[15px] font-medium hover:border-line-strong"
        >
          <Download className="size-4" aria-hidden />
          <span className={gu}>{t("crm.export")}</span>
        </a>
      </div>

      <dl className="mt-6 grid grid-cols-2 overflow-hidden rounded-[var(--radius-ticket)] border border-line bg-card md:grid-cols-4">
        {kpis.map((kpi, i) => (
          <div
            key={kpi.key}
            className={cx(
              "px-5 py-4",
              i % 2 === 1 && "border-l border-line",
              i >= 2 && "border-t border-line md:border-t-0",
              i === 2 && "md:border-l",
            )}
          >
            <dt className={cx("text-sm text-stone", gu)}>{t(kpi.key)}</dt>
            <dd className="num mt-1 text-[26px] font-semibold leading-none">{kpi.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("crm.search")}
            aria-label={t("crm.search")}
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Filter">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cx(
                "inline-flex h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors",
                filter === f.value ? "border-ink bg-ink text-white" : "border-line bg-card text-ink hover:border-line-strong",
                gu,
              )}
            >
              {t(f.key)}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <Notice tone="error" className={cx("mt-6", gu)}>
          {t("err.generic")}
        </Notice>
      ) : null}

      <div className="relative mt-6 overflow-x-auto rounded-[var(--radius-ticket)] border border-line bg-card">
        <table className="w-full min-w-[720px] border-collapse text-left text-[15px]">
          <thead>
            <tr className="border-b border-line text-sm text-stone">
              <th scope="col" className={cx("px-5 py-3 font-medium", gu)}>{t("crm.colName")}</th>
              <th scope="col" className={cx("px-5 py-3 font-medium", gu)}>{t("crm.colPhone")}</th>
              <th scope="col" className={cx("px-5 py-3 text-right font-medium", gu)}>{t("crm.colVisits")}</th>
              <th scope="col" className={cx("px-5 py-3 font-medium", gu)}>{t("crm.colLast")}</th>
              <th scope="col" className={cx("px-5 py-3 font-medium", gu)}>{t("crm.colJoined")}</th>
              <th scope="col" className="px-5 py-3">
                <span className="sr-only">{t("crm.message")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data === null ? (
              <tr>
                <td colSpan={6} className={cx("px-5 py-10 text-center text-stone", gu)}>
                  {t("common.loading")}
                </td>
              </tr>
            ) : data.customers.length === 0 ? (
              <tr>
                <td colSpan={6} className={cx("px-5 py-12 text-center text-stone", gu)}>
                  {t("crm.empty")}
                </td>
              </tr>
            ) : (
              data.customers.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0 hover:bg-paper/60">
                  <td className="px-5 py-3">
                    <span className="font-medium text-ink">{c.name}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className="num inline-flex items-center gap-1.5 text-ink">
                      {formatPhone(c.phone)}
                      {c.verified ? <BadgeCheck className="size-4 text-approve" aria-label={t("queue.verified")} /> : null}
                    </span>
                  </td>
                  <td className="num px-5 py-3 text-right">{c.totalVisits}</td>
                  <td className="num px-5 py-3 text-stone">
                    {c.lastVisitAt ? dateFmt.format(new Date(c.lastVisitAt)) : <span className={gu}>{t("crm.never")}</span>}
                  </td>
                  <td className="num px-5 py-3 text-stone">{dateFmt.format(new Date(c.createdAt))}</td>
                  <td className="px-5 py-2 text-right">
                    <a
                      href={waLink(c.phone, t("crm.followUp", { name: c.name, shop: shopName }))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-approve hover:bg-approve-soft"
                    >
                      <MessageCircle className="size-4" aria-hidden />
                      <span className={gu}>{t("crm.message")}</span>
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && pages > 1 ? (
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          <span className={cx("num text-stone", gu)}>{t("crm.page", { page, pages })}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="inline-flex h-11 items-center rounded-xl border border-line bg-card px-4 font-medium disabled:text-muted"
            >
              <span className={gu}>{t("crm.prev")}</span>
            </button>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex h-11 items-center rounded-xl border border-line bg-card px-4 font-medium disabled:text-muted"
            >
              <span className={gu}>{t("crm.next")}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
