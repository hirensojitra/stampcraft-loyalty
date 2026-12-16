import type { Metadata } from "next";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { ADMIN_LANG_COOKIE } from "@/lib/i18n";
import { I18nProvider } from "@/components/i18n-provider";
import { ToastProvider } from "@/components/ui";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { AdminShell } from "@/components/admin/admin-shell";
import { AccessBlocked } from "@/components/admin/access-blocked";
import { ownerAccount } from "@/lib/account";

export const metadata: Metadata = { title: "Counter | StampCraft", manifest: "/merchant.webmanifest" };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const lang = store.get(ADMIN_LANG_COOKIE)?.value === "gu" ? "gu" : "en";

  let content: React.ReactNode;
  try {
    const user = await requireShopUser();
    const shop = await prisma.shop.findUniqueOrThrow({
      where: { id: user.shopId },
      select: { name: true, nameGu: true, slug: true, themeAccent: true, logoUrl: true },
    });
    const account = user.role === "SHOP_OWNER" ? await ownerAccount(user.shopId) : null;
    content = (
      <AdminShell user={{ name: user.name, role: user.role }} shop={shop} account={account}>
        {children}
      </AdminShell>
    );
  } catch (err) {
    content = <AccessBlocked reason={err instanceof HttpError && err.code === "SESSION_ENDED" ? "session" : undefined} />;
  }

  return (
    <I18nProvider initialLang={lang} cookieName={ADMIN_LANG_COOKIE}>
      <ToastProvider>
        <ServiceWorkerRegister />
        {content}
      </ToastProvider>
    </I18nProvider>
  );
}
