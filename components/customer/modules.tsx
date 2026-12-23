"use client";

import { useEffect, useState } from "react";
import { Gift, QrCode, Sparkles, Stamp, Tickets, Trophy } from "lucide-react";
import QRCode from "qrcode";
import type { DictKey } from "@/lib/i18n";
import type {
  CustomerView,
  DietName,
  PublicMenuItem,
  PublicMenuSection,
  PublicWinner,
  WinItem,
  WinSourceName,
} from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Notice, Sheet, cx } from "../ui";
import { ConfettiBurst } from "./card-extras";

export type TabId = "menu" | "stamp" | "scratch" | "luckyDraw" | "winners";

/** The tabs this shop shows, in order. */
export function shopTabs(view: CustomerView): TabId[] {
  const m = view.shop.modules;
  const tabs: TabId[] = [];
  if (m.menu) tabs.push("menu");
  if (m.stamp) tabs.push("stamp");
  if (m.scratch) tabs.push("scratch");
  if (m.luckyDraw) tabs.push("luckyDraw");
  // Someone with rewards keeps their codes even if the owner turns the games off.
  if (m.stamp || m.scratch || m.luckyDraw || view.wins.length > 0) tabs.push("winners");
  return tabs;
}

const TAB_ICON = { menu: Gift, stamp: Stamp, scratch: Sparkles, luckyDraw: Tickets, winners: Trophy } as const;

export function TabBar({
  tabs,
  active,
  onChange,
  badges,
}: {
  tabs: TabId[];
  active: TabId;
  onChange: (t: TabId) => void;
  badges: Partial<Record<TabId, number>>;
}) {
  const { t, lang } = useI18n();
  if (tabs.length < 2) return null;
  return (
    <nav aria-label={t("tabs.label")} className="sticky top-0 z-20 -mx-5 mb-5 bg-[color-mix(in_srgb,var(--c-paper)_88%,transparent)] px-5 py-2 backdrop-blur">
      <div role="tablist" className="flex gap-1 rounded-2xl border border-line bg-card p-1">
        {tabs.map((id) => {
          const Icon = TAB_ICON[id];
          const on = id === active;
          const badge = badges[id] ?? 0;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(id)}
              className={cx(
                "relative flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[12px] font-medium transition-colors",
                on ? "bg-accent text-accent-ink" : "text-stone hover:text-ink",
                lang === "gu" && "font-gu",
              )}
            >
              <Icon className="size-[18px]" aria-hidden />
              <span className="max-w-full truncate px-1">{t(`tabs.${id}` as DictKey)}</span>
              {badge > 0 ? (
                <span className="num absolute right-1.5 top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-decline px-1 text-[11px] font-semibold leading-[18px] text-white">
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// ─── Digital menu ─────────────────────────────────────────────────────────

const DIET_COLOUR: Record<DietName, string> = { VEG: "#1e8a3c", NONVEG: "#b3261e", EGG: "#c98a00" };

/** The veg / non-veg / egg square. Decorative when a text label sits next to it. */
export function DietMark({ diet, decorative }: { diet: DietName; decorative?: boolean }) {
  const { t } = useI18n();
  return (
    <span
      className="inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]"
      style={{ borderColor: DIET_COLOUR[diet] }}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": t(`menu.diet.${diet}` as DictKey) })}
    >
      <span className="size-2 rounded-full" style={{ backgroundColor: DIET_COLOUR[diet] }} />
    </span>
  );
}

export function MenuView({ menu }: { menu: PublicMenuSection[] }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const [section, setSection] = useState<string | null>(null);
  const label = (x: { name: string; nameGu: string | null }) => (lang === "gu" && x.nameGu ? x.nameGu : x.name);
  if (!menu.length) return <Notice className={gu}>{t("menu.empty")}</Notice>;
  const shown = section ? menu.filter((s) => s.id === section) : menu;
  return (
    <div>
      {menu.length > 1 ? (
        <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1">
          {[{ id: null as string | null, name: t("menu.all"), nameGu: null }, ...menu].map((s) => (
            <button
              key={s.id ?? "all"}
              type="button"
              onClick={() => setSection(s.id)}
              aria-pressed={section === s.id}
              className={cx(
                "h-10 shrink-0 rounded-full border px-4 text-sm font-medium",
                section === s.id ? "border-ink bg-ink text-paper" : "border-line bg-card text-stone",
                (s.id === null || (lang === "gu" && s.nameGu)) && gu,
              )}
            >
              {label(s)}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-6">
        {shown.map((s) => (
          <section key={s.id} aria-label={label(s)}>
            <h2 className={cx("skin-title mb-2 text-[17px] font-semibold", lang === "gu" && s.nameGu && "font-gu")}>{label(s)}</h2>
            <ul className="ticket divide-y divide-line overflow-hidden">
              {s.items.map((item) => (
                <MenuRow key={item.id} item={item} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function MenuRow({ item }: { item: PublicMenuItem }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const name = lang === "gu" && item.nameGu ? item.nameGu : item.name;
  return (
    <li className={cx("flex gap-3 px-4 py-3.5", !item.isAvailable && "opacity-55")}>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          {item.diet ? (
            <span className="mt-[3px]">
              <DietMark diet={item.diet} />
            </span>
          ) : null}
          <p className={cx("text-[15px] font-medium leading-snug", lang === "gu" && item.nameGu && "font-gu")}>{name}</p>
        </div>
        {item.description ? <p className="mt-1 text-sm leading-snug text-stone">{item.description}</p> : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {item.price != null ? <span className="num text-[15px] font-semibold">₹{item.price.toLocaleString("en-IN")}</span> : null}
          {item.redeemable ? (
            <span className={cx("inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent", gu)}>
              <Gift className="size-3.5" aria-hidden />
              {t("menu.redeemable")}
            </span>
          ) : null}
          {!item.isAvailable ? <span className={cx("text-xs font-semibold text-decline", gu)}>{t("menu.soldOut")}</span> : null}
        </div>
      </div>
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt="" className="size-20 shrink-0 rounded-xl border border-line object-cover" loading="lazy" />
      ) : null}
    </li>
  );
}

// ─── Scratch cards ────────────────────────────────────────────────────────

export { ScratchTab } from "./scratch";

// ─── Winners ──────────────────────────────────────────────────────────────

function SourceTag({ source }: { source: WinSourceName }) {
  const { t, lang } = useI18n();
  const Icon = source === "STAMP_CARD" ? Stamp : Sparkles;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        source === "STAMP_CARD" ? "bg-accent/10 text-accent" : "bg-[#efe7fb] text-[#5b3a9b]",
        lang === "gu" && "font-gu",
      )}
    >
      <Icon className="size-3" aria-hidden />
      {t(`win.source.${source}` as DictKey)}
    </span>
  );
}

const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

export function WinnersTab({ wins, winners }: { wins: WinItem[]; winners: PublicWinner[] }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const [sub, setSub] = useState<"mine" | "all">("mine");
  const [qrFor, setQrFor] = useState<WinItem | null>(null);
  const locale = lang === "gu" ? "gu-IN" : "en-IN";
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
  const ready = wins.filter((w) => w.status === "PENDING");
  const past = wins.filter((w) => w.status !== "PENDING");

  return (
    <div>
      {winners.length ? (
        <div role="tablist" className="mb-4 flex gap-1 rounded-xl border border-line bg-card p-1">
          {(["mine", "all"] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={sub === id}
              onClick={() => setSub(id)}
              className={cx("h-10 flex-1 rounded-lg text-sm font-medium", sub === id ? "bg-ink text-paper" : "text-stone", gu)}
            >
              {t(id === "mine" ? "winners.mine" : "winners.all")}
            </button>
          ))}
        </div>
      ) : null}

      {sub === "all" ? (
        <ul className="ticket divide-y divide-line overflow-hidden">
          {winners.map((w) => (
            <li key={w.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                <Trophy className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cx("truncate text-[15px]", gu)}>{t("winners.line", { name: w.firstName, reward: w.rewardTitle })}</p>
                <div className="mt-0.5 flex items-center gap-2">
                  <SourceTag source={w.source} />
                  <span className="text-xs text-stone">{date(w.wonAt)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : !wins.length ? (
        <div className="ticket flex flex-col items-center px-6 py-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            <Trophy className="size-7" aria-hidden />
          </span>
          <p className={cx("mt-4 text-[17px] font-semibold", gu)}>{t("winners.none")}</p>
          <p className={cx("mt-1 text-sm text-stone", gu)}>{t("winners.noneHint")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {ready.length ? <p className={cx("text-sm font-medium text-stone", gu)}>{t("winners.showAtCounter")}</p> : null}
          {ready.map((w) => (
            <article key={w.id} className="ticket overflow-hidden">
              <div className="flex items-center gap-3 px-4 pb-3 pt-4">
                {w.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={w.imageUrl} alt="" className="size-14 rounded-xl object-cover" />
                ) : (
                  <span className="flex size-14 items-center justify-center rounded-xl bg-accent text-accent-ink">
                    <Gift className="size-7" aria-hidden />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <SourceTag source={w.source} />
                  <p className="mt-1 text-[17px] font-semibold leading-tight">{w.rewardTitle}</p>
                  <p className={cx("mt-0.5 text-xs text-stone", gu)}>
                    {t("winners.wonOn", { date: date(w.wonAt) })}
                    {w.expiresAt ? ` · ${t("winners.claimBy", { date: date(w.expiresAt) })}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-dashed border-line-strong bg-paper/60 px-4 py-3">
                <div>
                  <p className={cx("text-xs text-stone", gu)}>{t("win.codeLabel")}</p>
                  <p className="num font-mono text-[24px] font-semibold tracking-[0.18em]">{spaced(w.claimCode)}</p>
                </div>
                <Button variant="secondary" className="h-11 shrink-0" onClick={() => setQrFor(w)}>
                  <QrCode className="size-4" aria-hidden />
                  <span className={gu}>{t("winners.qr")}</span>
                </Button>
              </div>
            </article>
          ))}
          {past.length ? (
            <>
              <p className={cx("mt-3 text-sm font-medium text-stone", gu)}>{t("winners.past")}</p>
              <ul className="ticket divide-y divide-line overflow-hidden">
                {past.map((w) => (
                  <li key={w.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] text-stone">{w.rewardTitle}</p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <SourceTag source={w.source} />
                        <span className={cx("text-xs text-stone", gu)}>
                          {w.status === "REDEEMED" && w.redeemedAt ? t("winners.redeemedOn", { date: date(w.redeemedAt) }) : t(`win.status.${w.status}` as DictKey)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      )}

      <Sheet open={qrFor !== null} onClose={() => setQrFor(null)} title={qrFor?.rewardTitle ?? ""} closeLabel={t("common.close")}>
        {qrFor ? <CodeQr code={qrFor.claimCode} /> : null}
      </Sheet>
    </div>
  );
}

function CodeQr({ code }: { code: string }) {
  const { t, lang } = useI18n();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(code, { margin: 1, width: 560, errorCorrectionLevel: "M" })
      .then(setSrc)
      .catch(() => setSrc(null));
  }, [code]);
  return (
    <div className="flex flex-col items-center pb-2 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" className="size-64 rounded-2xl border border-line bg-white p-3" /> : <div className="size-64" />}
      <p className="num mt-4 font-mono text-[30px] font-semibold tracking-[0.2em]">{spaced(code)}</p>
      <p className={cx("mt-1 text-sm text-stone", lang === "gu" && "font-gu")}>{t("winners.showStaff")}</p>
    </div>
  );
}

/** Big moment when a stamp wins a reward: the code is ready straight away. */
export function WinCelebration({ win, onShowCode, onClose }: { win: WinItem | null; onShowCode: () => void; onClose: () => void }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  if (!win) return null;
  return (
    <Sheet open onClose={onClose} title={t("celebrate.title")} closeLabel={t("common.close")}>
      <ConfettiBurst show />
      <div className="flex flex-col items-center text-center">
        <div className="reward-pop">
          {win.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={win.imageUrl} alt="" className="reward-thumb size-40 object-cover shadow-[0_24px_50px_-24px_rgba(0,0,0,0.45)]" />
          ) : (
            <span className="reward-thumb reward-thumb-empty inline-flex size-40 items-center justify-center">
              <Gift className="size-1/2 text-accent" strokeWidth={1.75} aria-hidden />
            </span>
          )}
        </div>
        <p className="mt-5 text-[22px] font-semibold leading-tight text-ink">{win.rewardTitle}</p>
        <p className={cx("mt-3 text-[15px] leading-relaxed text-stone", gu)}>{t("celebrate.bodyCode")}</p>
        <p className="num mt-3 rounded-xl border border-dashed border-line-strong px-4 py-2 font-mono text-[26px] font-semibold tracking-[0.2em]">
          {spaced(win.claimCode)}
        </p>
      </div>
      <div className="mt-6 flex flex-col gap-2">
        <Button size="lg" variant="accent" block onClick={onShowCode}>
          <Trophy className="size-5" aria-hidden />
          <span className={gu}>{t("celebrate.seeWinners")}</span>
        </Button>
        <Button size="lg" variant="ghost" block onClick={onClose}>
          <span className={gu}>{t("celebrate.later")}</span>
        </Button>
      </div>
    </Sheet>
  );
}
