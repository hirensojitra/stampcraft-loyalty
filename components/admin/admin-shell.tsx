"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, LogOut } from "lucide-react";
import { accentStyle } from "@/lib/color";
import type { DictKey } from "@/lib/i18n";
import type { RoleName } from "@/lib/types";
import { LangToggle, useI18n } from "../i18n-provider";
import { cx } from "../ui";

const NAV: { href: string; key: DictKey; ownerOnly: boolean }[] = [
  { href: "/admin", key: "nav.queue", ownerOnly: false },
  { href: "/admin/offers", key: "nav.offers", ownerOnly: true },
  { href: "/admin/customers", key: "nav.customers", ownerOnly: true },
  { href: "/admin/profile", key: "nav.profile", ownerOnly: true },
  { href: "/admin/staff", key: "nav.staff", ownerOnly: true },
];

export function AdminShell({
  user,
  shop,
  children,
}: {
  user: { name: string; role: RoleName };
  shop: { name: string; nameGu: string | null; slug: string; themeAccent: string };
  children: React.ReactNode;
}) {
  const { t, lang } = useI18n();
  const pathname = usePathname();
  const gu = lang === "gu" ? "font-gu" : "";
  const isOwner = user.role === "SHOP_OWNER";
  const items = NAV.filter((n) => isOwner || !n.ownerOnly);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.href = "/login";
  }

  return (
    <div style={accentStyle(shop.themeAccent)} className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 pt-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className={cx("truncate text-[17px] font-semibold", lang === "gu" && shop.nameGu && "font-gu")}>
              {lang === "gu" && shop.nameGu ? shop.nameGu : shop.name}
            </p>
            <p className="truncate text-xs text-stone">
              {user.name}
              <span className={cx("ml-1.5", gu)}>({isOwner ? t("staff.owner") : t("staff.member")})</span>
            </p>
          </div>
          <a
            href={`/s/${shop.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-11 items-center gap-2 rounded-full px-3 text-sm text-stone hover:text-ink sm:inline-flex"
          >
            <ExternalLink className="size-4" aria-hidden />
            <span className={gu}>{t("nav.viewCard")}</span>
          </a>
          <LangToggle />
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label={t("common.signOut")}
            className="inline-flex size-11 items-center justify-center rounded-full text-stone hover:bg-black/[0.04] hover:text-ink"
          >
            <LogOut className="size-5" aria-hidden />
          </button>
        </div>
        {items.length > 1 ? (
          <nav className="mx-auto max-w-6xl overflow-x-auto px-2 sm:px-4" aria-label="Main">
            <ul className="flex min-w-max gap-1">
              {items.map((item) => {
                const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "relative inline-flex h-12 items-center px-3 text-[15px] transition-colors",
                        active ? "font-semibold text-ink" : "text-stone hover:text-ink",
                        gu,
                      )}
                    >
                      {t(item.key)}
                      {active ? <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-accent" /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : (
          <div className="h-3" />
        )}
      </header>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</div>
    </div>
  );
}
