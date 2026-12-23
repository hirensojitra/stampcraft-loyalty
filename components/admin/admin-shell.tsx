"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BellRing,
  ChevronRight,
  ExternalLink,
  KeyRound,
  LogOut,
  Menu,
  Palette,
  Sparkles,
  Store,
  Ticket,
  Tickets,
  Trophy,
  UserCog,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { accentStyle } from "@/lib/color";
import type { DictKey } from "@/lib/i18n";
import type { RoleName } from "@/lib/types";
import { LangToggle, useI18n } from "../i18n-provider";
import { Sheet, cx } from "../ui";
import type { OwnerAccount } from "@/lib/account";
import { AccountProvider } from "../account/account-context";
import { AccountNotices } from "../account/account-notices";
import { ChangePasswordSheet } from "../account/change-password";

interface NavItem {
  href: string;
  key: DictKey;
  short: DictKey;
  icon: LucideIcon;
  ownerOnly: boolean;
  /** Shown in the phone's bottom bar; the rest go under More. */
  primary: boolean;
}

const NAV: NavItem[] = [
  { href: "/admin", key: "nav.queue", short: "nav.short.queue", icon: BellRing, ownerOnly: false, primary: true },
  { href: "/admin/winners", key: "nav.winners", short: "nav.short.winners", icon: Trophy, ownerOnly: false, primary: true },
  { href: "/admin/offers", key: "nav.offers", short: "nav.short.offers", icon: Ticket, ownerOnly: true, primary: true },
  { href: "/admin/customers", key: "nav.customers", short: "nav.short.customers", icon: Users, ownerOnly: true, primary: true },
  { href: "/admin/scratch", key: "nav.scratch", short: "nav.scratch", icon: Sparkles, ownerOnly: true, primary: false },
  { href: "/admin/lucky-draw", key: "nav.luckyDraw", short: "nav.luckyDraw", icon: Tickets, ownerOnly: true, primary: false },
  { href: "/admin/menu", key: "nav.menu", short: "nav.menu", icon: UtensilsCrossed, ownerOnly: true, primary: false },
  { href: "/admin/style", key: "nav.style", short: "nav.short.style", icon: Palette, ownerOnly: true, primary: false },
  { href: "/admin/profile", key: "nav.profile", short: "nav.profile", icon: Store, ownerOnly: true, primary: false },
  { href: "/admin/staff", key: "nav.staff", short: "nav.staff", icon: UserCog, ownerOnly: true, primary: false },
];

const isActive = (href: string, pathname: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

function ShopMark({ shop, size = "md" }: { shop: { name: string; logoUrl: string | null }; size?: "sm" | "md" }) {
  const box = size === "sm" ? "size-9 rounded-xl text-[15px]" : "size-11 rounded-2xl text-lg";
  return shop.logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={shop.logoUrl} alt="" className={cx(box, "shrink-0 border border-line bg-card object-cover")} />
  ) : (
    <span
      className={cx(
        box,
        "inline-flex shrink-0 items-center justify-center bg-accent font-semibold text-accent-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_14px_-8px_var(--accent)]",
      )}
      aria-hidden
    >
      {shop.name.charAt(0).toUpperCase()}
    </span>
  );
}

export function AdminShell({
  user,
  shop,
  account = null,
  children,
}: {
  account?: OwnerAccount | null;
  user: { name: string; role: RoleName };
  shop: { name: string; nameGu: string | null; slug: string; themeAccent: string; logoUrl: string | null };
  children: React.ReactNode;
}) {
  const { t, lang } = useI18n();
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const gu = lang === "gu" ? "font-gu" : "";
  const isOwner = user.role === "SHOP_OWNER";
  const items = NAV.filter((n) => isOwner || !n.ownerOnly);
  const primary = items.filter((n) => n.primary);
  const secondary = items.filter((n) => !n.primary);
  const hasBottomBar = items.length > 1;
  const shopName = lang === "gu" && shop.nameGu ? shop.nameGu : shop.name;
  const roleLabel = isOwner ? t("staff.owner") : t("staff.member");
  const moreActive = secondary.some((n) => isActive(n.href, pathname));

  useEffect(() => setMoreOpen(false), [pathname]);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.href = "/login";
  }

  const customerLink = (
    <a
      href={`/s/${shop.slug}`}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 rounded-2xl border border-line bg-card px-3.5 py-3 text-sm transition-colors hover:border-line-strong"
    >
      <span className="inline-flex size-8 items-center justify-center rounded-xl bg-accent/10 text-accent">
        <ExternalLink className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block font-medium text-ink", gu)}>{t("nav.viewCard")}</span>
        <span className="block truncate text-xs text-stone">/s/{shop.slug}</span>
      </span>
      <ChevronRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
    </a>
  );

  return (
    <div style={accentStyle(shop.themeAccent)} className="admin-app min-h-dvh lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      {/* ─── Desktop sidebar ─────────────────────────────────────────────── */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-[linear-gradient(180deg,var(--c-card),color-mix(in_srgb,var(--c-card)_70%,var(--c-paper)))] lg:flex">
        <div className="flex items-center gap-3 px-5 pb-5 pt-6">
          <ShopMark shop={shop} />
          <div className="min-w-0">
            <p className={cx("truncate text-[16px] font-semibold leading-tight", lang === "gu" && shop.nameGu && "font-gu")}>{shopName}</p>
            <p className="mt-0.5 text-xs text-stone">StampCraft</p>
          </div>
        </div>

        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3">
          <ul className="flex flex-col gap-1">
            {items.map((item) => {
              const active = isActive(item.href, pathname);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "relative flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors",
                      active ? "bg-accent/10 font-semibold text-ink" : "text-stone hover:bg-black/[0.035] hover:text-ink",
                      gu,
                    )}
                  >
                    {active ? <span className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-accent" aria-hidden /> : null}
                    <Icon className={cx("size-[18px]", active ? "text-accent" : "text-muted")} aria-hidden />
                    {t(item.key)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex flex-col gap-3 p-4">
          {customerLink}
          <div className="flex items-center gap-2 rounded-2xl px-1 py-1">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-paper" aria-hidden>
              {user.name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className={cx("truncate text-xs text-stone", gu)}>{roleLabel}</p>
            </div>
            <LangToggle className="h-9 min-w-9 px-3" />
            <button
              type="button"
              onClick={() => setPwOpen(true)}
              aria-label={t("password.changeTitle")}
              title={t("password.changeTitle")}
              className="inline-flex size-9 items-center justify-center rounded-full text-stone hover:bg-black/[0.05] hover:text-ink"
            >
              <KeyRound className="size-[18px]" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label={t("common.signOut")}
              className="inline-flex size-9 items-center justify-center rounded-full text-stone hover:bg-black/[0.05] hover:text-ink"
            >
              <LogOut className="size-[18px]" aria-hidden />
            </button>
          </div>
        </div>
      </aside>

      {/* ─── Phone and tablet top bar ────────────────────────────────────── */}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2.5 sm:px-6">
            <ShopMark shop={shop} size="sm" />
            <div className="min-w-0 flex-1">
              <p className={cx("truncate text-[15px] font-semibold leading-tight", lang === "gu" && shop.nameGu && "font-gu")}>{shopName}</p>
              <p className="truncate text-xs text-stone">
                {user.name} · <span className={gu}>{roleLabel}</span>
              </p>
            </div>
            <LangToggle className="h-10 min-w-10 px-3" />
            <button
              type="button"
              onClick={() => setPwOpen(true)}
              aria-label={t("password.changeTitle")}
              className="inline-flex size-10 items-center justify-center rounded-full text-stone hover:bg-black/[0.05] hover:text-ink"
            >
              <KeyRound className="size-5" aria-hidden />
            </button>
            {hasBottomBar ? null : (
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label={t("common.signOut")}
                className="inline-flex size-10 items-center justify-center rounded-full text-stone hover:bg-black/[0.05] hover:text-ink"
              >
                <LogOut className="size-5" aria-hidden />
              </button>
            )}
          </div>
        </header>

        <main
          className={cx(
            "mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6 sm:pt-7 lg:px-10 lg:pb-12 lg:pt-10",
            hasBottomBar ? "pb-[calc(6rem+env(safe-area-inset-bottom))]" : "pb-10",
          )}
        >
          <AccountProvider value={account}>
            <AccountNotices shopName={shop.name} />
            {children}
          </AccountProvider>
        </main>
      </div>

      {/* ─── Phone bottom bar ────────────────────────────────────────────── */}
      {hasBottomBar ? (
        <nav
          aria-label="Main"
          className="admin-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        >
          <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${primary.length + (secondary.length ? 1 : 0)}, minmax(0, 1fr))` }}>
            {primary.map((item) => {
              const active = isActive(item.href, pathname);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium"
                  >
                    <span
                      className={cx(
                        "inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                        active ? "bg-accent text-accent-ink" : "text-stone",
                      )}
                    >
                      <Icon className="size-[18px]" aria-hidden />
                    </span>
                    <span className={cx("max-w-full truncate px-1", active ? "text-ink" : "text-stone", gu)}>{t(item.short)}</span>
                  </Link>
                </li>
              );
            })}
            {secondary.length ? (
              <li>
                <button
                  type="button"
                  onClick={() => setMoreOpen(true)}
                  aria-haspopup="dialog"
                  className="flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium"
                >
                  <span
                    className={cx(
                      "inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                      moreActive ? "bg-accent text-accent-ink" : "text-stone",
                    )}
                  >
                    <Menu className="size-[18px]" aria-hidden />
                  </span>
                  <span className={cx(moreActive ? "text-ink" : "text-stone", gu)}>{t("nav.short.more")}</span>
                </button>
              </li>
            ) : null}
          </ul>
        </nav>
      ) : null}

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t("nav.short.more")} closeLabel={t("common.close")}>
        <ul className="flex flex-col gap-1">
          {secondary.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "flex h-14 items-center gap-3 rounded-2xl px-3 text-[15px] font-medium",
                    active ? "bg-accent/10" : "hover:bg-black/[0.035]",
                    gu,
                  )}
                >
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-paper text-stone">
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  <span className="flex-1">{t(item.key)}</span>
                  <ChevronRight className="size-4 text-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-4">{customerLink}</div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line text-[15px] font-medium text-decline hover:bg-decline-soft"
        >
          <LogOut className="size-4" aria-hidden />
          <span className={gu}>{t("common.signOut")}</span>
        </button>
      </Sheet>
      <ChangePasswordSheet open={pwOpen} onClose={() => setPwOpen(false)} portal="shop" />
    </div>
  );
}
