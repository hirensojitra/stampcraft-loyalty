import type { Metadata } from "next";
import { requireSuperAdmin, type SessionUser } from "@/lib/auth";
import { HttpError } from "@/lib/http";
import { ADMIN_LANG_COOKIE } from "@/lib/i18n";
import { I18nProvider } from "@/components/i18n-provider";
import { ToastProvider } from "@/components/ui";
import { AccessBlocked } from "@/components/admin/access-blocked";
import { SuperShell } from "@/components/super/shell";

export const metadata: Metadata = { title: "Super admin | StampCraft" };
export const dynamic = "force-dynamic";

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  let user: SessionUser | null = null;
  let sessionEnded = false;
  try {
    user = await requireSuperAdmin();
  } catch (err) {
    sessionEnded = err instanceof HttpError && err.code === "SESSION_ENDED";
  }
  return (
    <I18nProvider initialLang="en" cookieName={ADMIN_LANG_COOKIE}>
      <ToastProvider>
        {user ? <SuperShell adminName={user.name}>{children}</SuperShell> : <AccessBlocked portal="admin" reason={sessionEnded ? "session" : undefined} />}
      </ToastProvider>
    </I18nProvider>
  );
}
