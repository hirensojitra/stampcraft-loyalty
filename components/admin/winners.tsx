"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Gift, Search, Sparkles, Stamp, Undo2 } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import type { DictKey } from "@/lib/i18n";
import type { RealtimeEvent, ShopWinItem, WinSourceName, WinStatusName } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Input, Notice, cx, useNow, useToast } from "../ui";

const SOURCES = ["", "STAMP_CARD", "SCRATCH_CARD", "LUCKY_DRAW"] as const;
const STATUSES = ["PENDING", "REDEEMED", "EXPIRED", ""] as const;

export function SourceBadge({ source }: { source: WinSourceName }) {
  const { t, lang } = useI18n();
  const Icon = source === "STAMP_CARD" ? Stamp : Sparkles;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
        source === "STAMP_CARD" ? "bg-accent/10 text-accent" : "bg-[#efe7fb] text-[#5b3a9b]",
        lang === "gu" && "font-gu",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {t(`win.source.${source}` as DictKey)}
    </span>
  );
}

export function WinStatusBadge({ status }: { status: WinStatusName }) {
  const { t, lang } = useI18n();
  const tone =
    status === "PENDING" ? "bg-approve-soft text-approve" : status === "REDEEMED" ? "bg-black/[0.05] text-stone" : "bg-decline-soft text-decline";
  return <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", tone, lang === "gu" && "font-gu")}>{t(`win.status.${status}` as DictKey)}</span>;
}

/** The claim code, spaced for reading out: K7P 2QX. */
export const spacedCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

export function Winners() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const now = useNow(5000);
  const gu = lang === "gu" ? "font-gu" : "";
  const locale = lang === "gu" ? "gu-IN" : "en-IN";
  const [source, setSource] = useState<(typeof SOURCES)[number]>("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("PENDING");
  const [query, setQuery] = useState("");
  const [wins, setWins] = useState<ShopWinItem[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<WinStatusName, number>>>({});
  const [code, setCode] = useState("");
  const [found, setFound] = useState<ShopWinItem | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const describe = useCallback((err: unknown) => (err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic")), [t]);
  const when = (iso: string) => new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (source) params.set("source", source);
    if (status) params.set("status", status);
    if (query.trim()) params.set("q", query.trim());
    const res = await api<{ wins: ShopWinItem[]; counts: Partial<Record<WinStatusName, number>> }>(`/api/merchant/winners?${params}`);
    setWins(res.wins);
    setCounts(res.counts);
  }, [source, status, query]);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load().catch(() => setWins([])), query ? 250 : 0);
  }, [load, query]);

  // Live: a stamp or scratch card wins, or another screen hands a reward over.
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    const es = new EventSource("/api/merchant/stream");
    es.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data) as RealtimeEvent;
        if (event.type === "win.created" || event.type === "win.updated") {
          void loadRef.current();
          setFound((f) => (f && f.id === event.win.id ? { ...f, ...event.win } : f));
        }
      } catch {
        /* ignore malformed frames */
      }
    };
    return () => es.close();
  }, []);

  async function findCode(e: React.FormEvent) {
    e.preventDefault();
    setCodeError(null);
    setFound(null);
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length < 4) return setCodeError(t("err.WIN_NOT_FOUND"));
    try {
      setFound((await api<{ win: ShopWinItem }>(`/api/merchant/winners/${clean}`)).win);
    } catch (err) {
      setCodeError(describe(err));
    }
  }

  async function redeem(win: ShopWinItem) {
    setWorking(win.id);
    try {
      const res = await api<{ win: ShopWinItem }>("/api/merchant/winners/redeem", { body: { id: win.id } });
      if (found?.id === win.id) setFound(res.win);
      toast(t("win.redeemed", { reward: win.rewardTitle, name: win.customer.name }), "success", {
        action: { label: t("win.undo"), onClick: () => void undo(res.win) },
        duration: 10_000,
      });
      await load();
    } catch (err) {
      toast(describe(err), "error");
      await load();
    } finally {
      setWorking(null);
    }
  }

  async function undo(win: ShopWinItem) {
    try {
      const res = await api<{ win: ShopWinItem }>(`/api/merchant/winners/${win.id}`, { method: "DELETE" });
      setFound((f) => (f?.id === win.id ? res.win : f));
      toast(t("win.undone"));
      await load();
    } catch (err) {
      toast(describe(err), "error");
    }
  }

  const card = (w: ShopWinItem, highlight = false) => {
    const canUndo = w.status === "REDEEMED" && w.undoUntil && new Date(w.undoUntil).getTime() > now;
    return (
      <li
        key={w.id}
        className={cx(
          "flex flex-col gap-3 rounded-2xl border bg-card p-4 min-[560px]:flex-row min-[560px]:items-center",
          highlight ? "border-ink shadow-[0_12px_30px_-20px_rgba(0,0,0,0.5)]" : "border-line",
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {w.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={w.imageUrl} alt="" className="size-14 shrink-0 rounded-xl border border-line object-cover" />
          ) : (
            <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <Gift className="size-6" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <SourceBadge source={w.source} />
              <WinStatusBadge status={w.status} />
            </div>
            <p className="mt-1 truncate text-[16px] font-semibold">{w.rewardTitle}</p>
            <p className="truncate text-sm text-stone">
              {w.customer.name} · <span className="num">{formatPhone(w.customer.phone)}</span>
            </p>
            <p className={cx("mt-0.5 text-xs text-stone", gu)}>
              {w.status === "REDEEMED" && w.redeemedAt
                ? `${t("win.redeemedAt", { time: when(w.redeemedAt) })}${w.redeemedBy ? ` ${t("win.redeemedBy", { name: w.redeemedBy })}` : ""}`
                : w.status === "PENDING" && w.expiresAt
                  ? `${t("win.wonAt", { time: when(w.wonAt) })} · ${t("win.expiresAt", { time: when(w.expiresAt) })}`
                  : t("win.wonAt", { time: when(w.wonAt) })}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 min-[560px]:flex-col min-[560px]:items-end">
          <span className="num rounded-lg border border-dashed border-line-strong px-2.5 py-1 font-mono text-[15px] font-semibold tracking-[0.12em]" aria-label={t("win.codeLabel")}>
            {spacedCode(w.claimCode)}
          </span>
          {w.status === "PENDING" ? (
            <Button variant="accent" loading={working === w.id} onClick={() => void redeem(w)} className="h-11">
              <span className={gu}>{t("win.redeem")}</span>
            </Button>
          ) : canUndo ? (
            <Button variant="ghost" onClick={() => void undo(w)} className="h-11">
              <Undo2 className="size-4" aria-hidden />
              <span className={gu}>{t("win.undo")}</span>
            </Button>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="mb-5">
        <h1 className={cx("text-[26px] font-semibold tracking-tight", gu)}>{t("win.title")}</h1>
        <p className={cx("mt-1 text-[15px] text-stone", gu)}>{t("win.subtitle")}</p>
      </div>

      <form onSubmit={findCode} className="ticket mb-5 flex flex-col gap-3 p-4 min-[480px]:flex-row min-[480px]:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className={cx("text-sm font-medium", gu)}>{t("win.codeLabel")}</span>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={t("win.codePlaceholder")}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={9}
            className="num font-mono text-[18px] tracking-[0.15em]"
          />
        </label>
        <Button type="submit" size="lg" className="min-[480px]:w-32">
          <Search className="size-4" aria-hidden />
          <span className={gu}>{t("win.find")}</span>
        </Button>
      </form>
      {codeError ? (
        <Notice tone="error" className={cx("mb-5", gu)}>
          {codeError}
        </Notice>
      ) : null}
      {found ? <ul className="mb-6">{card(found, true)}</ul> : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-line bg-card p-1" role="tablist" aria-label={t("win.filterSource")}>
          {SOURCES.map((s) => (
            <button
              key={s || "all"}
              type="button"
              role="tab"
              aria-selected={source === s}
              onClick={() => setSource(s)}
              className={cx("h-9 rounded-lg px-3 text-sm font-medium", source === s ? "bg-ink text-paper" : "text-stone hover:text-ink", gu)}
            >
              {t(s ? (`win.source.${s}` as DictKey) : "win.source.all")}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="sr-only">{t("win.filterStatus")}</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as (typeof STATUSES)[number])}
            className={cx("h-11 rounded-xl border border-line bg-card px-3 text-[15px]", gu)}
          >
            {STATUSES.map((s) => (
              <option key={s || "all"} value={s}>
                {t(s ? (`win.status.${s}` as DictKey) : "win.status.all")}
                {s && counts[s] ? ` (${counts[s]})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="relative block min-w-0 flex-1 basis-56">
          <span className="sr-only">{t("win.search")}</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("win.search")}
            className={cx("h-11 w-full rounded-xl border border-line bg-card pl-10 pr-3.5 text-[15px] placeholder:text-muted", gu)}
          />
        </label>
      </div>

      {wins === null ? <p className={cx("py-10 text-center text-stone", gu)}>{t("common.loading")}</p> : null}
      {wins && !wins.length ? <p className={cx("py-10 text-center text-stone", gu)}>{t("win.empty")}</p> : null}
      <ul className="flex flex-col gap-2">{(wins ?? []).filter((w) => w.id !== found?.id).map((w) => card(w))}</ul>
    </div>
  );
}
