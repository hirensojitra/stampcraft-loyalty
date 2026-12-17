"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeIndianRupee,
  ChevronRight,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  Shapes,
  Sparkles,
  Store,
  Tags,
  Users,
  type LucideIcon,
} from "lucide-react";
import { accentStyle } from "@/lib/color";
import { Sheet, cx } from "../ui";
import { ChangePasswordSheet } from "../account/change-password";

interface NavItem {
  href: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  primary: boolean;
}

const NAV: NavItem[] = [
  { href: "/super-admin", label: "Overview", icon: LayoutDashboard, primary: true },
  { href: "/super-admin/shops", label: "Shops", icon: Store, primary: true },
  { href: "/super-admin/payments", label: "Payments", icon: BadgeIndianRupee, primary: true },
  { href: "/super-admin/leads", label: "Leads", icon: Sparkles, primary: true },
  { href: "/super-admin/plans", label: "Plans", icon: Tags, primary: false },
  { href: "/super-admin/categories", label: "Categories", icon: Shapes, primary: false },
  { href: "/super-admin/people", label: "People", icon: Users, primary: false },
  { href: "/super-admin/whatsapp", label: "WhatsApp", icon: MessageCircle, primary: false },
  { href: "/super-admin/settings", label: "Settings and notices", short: "Settings", icon: Settings, primary: false },
  { href: "/super-admin/log", label: "Action log", icon: History, primary: false },
];

const isActive = (href: string, pathname: string) => (href === "/super-admin" ? pathname === href : pathname.startsWith(href));

export function SuperShell({ adminName, children }: { adminName: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const primary = NAV.filter((n) => n.primary);
  const secondary = NAV.filter((n) => !n.primary);
  const moreActive = secondary.some((n) => isActive(n.href, pathname));
  useEffect(() => setMoreOpen(false), [pathname]);

  async function signOut() {
    await fetch("/api/auth/logout?portal=admin", { method: "POST" }).catch(() => undefined);
    window.location.href = "/super-admin/login";
  }

  const mark = (
    <span
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-ink text-lg font-semibold text-paper shadow-[0_6px_14px_-8px_rgba(0,0,0,0.5)]"
      aria-hidden
    >
      S
    </span>
  );

  return (
    <div style={accentStyle("#C84B31")} className="admin-app min-h-dvh lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-[linear-gradient(180deg,var(--c-card),color-mix(in_srgb,var(--c-card)_70%,var(--c-paper)))] lg:flex">
        <div className="flex items-center gap-3 px-5 pb-5 pt-6">
          {mark}
          <div className="min-w-0">
            <p className="truncate text-[16px] font-semibold leading-tight">StampCraft</p>
            <p className="mt-0.5 text-xs text-stone">Super admin</p>
          </div>
        </div>
        <nav aria-label="Super admin" className="flex-1 overflow-y-auto px-3">
          <ul className="flex flex-col gap-1">
            {NAV.map((item) => {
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
                    )}
                  >
                    {active ? <span className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-accent" aria-hidden /> : null}
                    <Icon className={cx("size-[18px]", active ? "text-accent" : "text-muted")} aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex items-center gap-2 p-4">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-paper" aria-hidden>
            {adminName.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{adminName}</p>
            <p className="truncate text-xs text-stone">Super admin</p>
          </div>
          <button
            type="button"
            onClick={() => setPwOpen(true)}
            aria-label="Change password"
            title="Change password"
            className="inline-flex size-9 items-center justify-center rounded-full text-stone hover:bg-black/[0.05] hover:text-ink"
          >
            <KeyRound className="size-[18px]" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label="Sign out"
            className="inline-flex size-9 items-center justify-center rounded-full text-stone hover:bg-black/[0.05] hover:text-ink"
          >
            <LogOut className="size-[18px]" aria-hidden />
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2.5 sm:px-6">
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-ink text-[15px] font-semibold text-paper" aria-hidden>
              S
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight">StampCraft</p>
              <p className="truncate text-xs text-stone">{adminName} · Super admin</p>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-7 lg:px-10 lg:pb-12 lg:pt-10">
          {children}
        </main>
      </div>

      <nav
        aria-label="Super admin"
        className="admin-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {primary.map((item) => {
            const active = isActive(item.href, pathname);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link href={item.href} aria-current={active ? "page" : undefined} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium">
                  <span className={cx("inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors", active ? "bg-accent text-accent-ink" : "text-stone")}>
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  <span className={cx("max-w-full truncate px-1", active ? "text-ink" : "text-stone")}>{item.short ?? item.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className="flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium"
            >
              <span className={cx("inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors", moreActive ? "bg-accent text-accent-ink" : "text-stone")}>
                <Menu className="size-[18px]" aria-hidden />
              </span>
              <span className={moreActive ? "text-ink" : "text-stone"}>More</span>
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <ul className="flex flex-col gap-1">
          {secondary.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx("flex h-14 items-center gap-3 rounded-2xl px-3 text-[15px] font-medium", active ? "bg-accent/10" : "hover:bg-black/[0.035]")}
                >
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-paper text-stone">
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  <span className="flex-1">{item.label}</span>
                  <ChevronRight className="size-4 text-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => {
            setMoreOpen(false);
            setPwOpen(true);
          }}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line text-[15px] font-medium hover:bg-black/[0.035]"
        >
          <KeyRound className="size-4" aria-hidden />
          Change password
        </button>
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line text-[15px] font-medium text-decline hover:bg-decline-soft"
        >
          <LogOut className="size-4" aria-hidden />
          Sign out
        </button>
      </Sheet>
      <ChangePasswordSheet open={pwOpen} onClose={() => setPwOpen(false)} portal="admin" />
    </div>
  );
}
