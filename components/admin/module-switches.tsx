"use client";

import { useState } from "react";
import Link from "next/link";
import { Lock, Sparkles, Stamp, Tickets, UtensilsCrossed } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import type { DictKey } from "@/lib/i18n";
import { useI18n } from "../i18n-provider";
import { Input, Notice, Switch, cx, useToast } from "../ui";

export interface ModuleState {
  stampEnabled: boolean;
  scratchEnabled: boolean;
  menuEnabled: boolean;
  luckyDrawEnabled: boolean;
  scratchAllowed: boolean;
  menuAllowed: boolean;
  luckyDrawAllowed: boolean;
  winExpiryDays: number | null;
}

/** What the customer page shows. Any mix can be on together. */
export function ModuleSwitches({ initial }: { initial: ModuleState }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [expiry, setExpiry] = useState(initial.winExpiryDays ? String(initial.winExpiryDays) : "");

  async function save(patch: Partial<ModuleState>, key: string) {
    const before = state;
    setState({ ...state, ...patch });
    setBusy(key);
    try {
      await api("/api/merchant/shop", { method: "PATCH", body: patch });
      toast(t("common.saved"), "success");
    } catch (err) {
      setState(before);
      toast(err instanceof ApiError && err.dictKey ? t(err.dictKey) : err instanceof ApiError ? err.message : t("err.generic"), "error");
    } finally {
      setBusy(null);
    }
  }

  const rows: { key: "stampEnabled" | "scratchEnabled" | "menuEnabled" | "luckyDrawEnabled"; icon: typeof Stamp; allowed: boolean; href: string }[] = [
    { key: "stampEnabled", icon: Stamp, allowed: true, href: "/admin/offers" },
    { key: "scratchEnabled", icon: Sparkles, allowed: state.scratchAllowed, href: "/admin/scratch" },
    { key: "luckyDrawEnabled", icon: Tickets, allowed: state.luckyDrawAllowed, href: "/admin/lucky-draw" },
    { key: "menuEnabled", icon: UtensilsCrossed, allowed: state.menuAllowed, href: "/admin/menu" },
  ];

  return (
    <section className="grid grid-cols-1 gap-5 pb-8 md:grid-cols-[220px_minmax(0,1fr)]">
      <div>
        <h2 className={cx("text-base font-semibold", gu)}>{t("modules.title")}</h2>
        <p className={cx("mt-1 text-sm text-stone", gu)}>{t("modules.hint")}</p>
      </div>
      <div className="flex flex-col gap-3">
        {rows.map(({ key, icon: Icon, allowed, href }) => (
          <div key={key} className="flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className={cx("text-[15px] font-medium", gu)}>{t(`modules.${key}` as DictKey)}</p>
              <p className={cx("text-sm text-stone", gu)}>
                {allowed ? (
                  <Link href={href} className="underline-offset-4 hover:underline">
                    {t(`modules.${key}.hint` as DictKey)}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Lock className="size-3.5" aria-hidden />
                    {t("modules.notInPlan")}
                  </span>
                )}
              </p>
            </div>
            <Switch
              checked={state[key] && allowed}
              disabled={!allowed || busy !== null}
              label={t(`modules.${key}` as DictKey)}
              onChange={(v) => void save({ [key]: v }, key)}
            />
          </div>
        ))}
        {state.scratchEnabled && !state.stampEnabled ? <Notice tone="warn" className={gu}>{t("modules.scratchNeedsStamp")}</Notice> : null}
        {state.luckyDrawEnabled && !state.stampEnabled ? <Notice tone="warn" className={gu}>{t("modules.luckyDrawNeedsStamp")}</Notice> : null}

        <form
          className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            const n = expiry.trim() ? Math.round(Number(expiry)) : null;
            void save({ winExpiryDays: n && n > 0 ? n : null }, "expiry");
          }}
        >
          <label className="flex min-w-0 flex-1 basis-48 flex-col gap-1.5">
            <span className={cx("text-[15px] font-medium", gu)}>{t("modules.expiry")}</span>
            <span className={cx("text-sm text-stone", gu)}>{t("modules.expiryHint")}</span>
            <Input type="number" min={1} max={365} inputMode="numeric" className="num mt-1" value={expiry} onChange={(e) => setExpiry(e.target.value)} placeholder={t("modules.expiryNever")} />
          </label>
          <button type="submit" disabled={busy !== null} className={cx("h-12 rounded-xl border border-line px-4 text-[15px] font-medium hover:border-line-strong", gu)}>
            {t("common.save")}
          </button>
        </form>
      </div>
    </section>
  );
}
