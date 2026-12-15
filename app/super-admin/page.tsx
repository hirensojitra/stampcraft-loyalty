import type { Metadata } from "next";
import { requireSuperAdmin, type SessionUser } from "@/lib/auth";
import { HttpError } from "@/lib/http";
import { ADMIN_LANG_COOKIE } from "@/lib/i18n";
import { I18nProvider } from "@/components/i18n-provider";
import { ToastProvider } from "@/components/ui";
import { AccessBlocked } from "@/components/admin/access-blocked";
import { SuperAdmin } from "@/components/super/super-admin";

export const metadata: Metadata = { title: "Super admin | StampCraft" };
export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  let user: SessionUser | null = null;
  let sessionEnded = false;
  try {
    user = await requireSuperAdmin();
  } catch (err) {
    user = null;
    sessionEnded = err instanceof HttpError && err.code === "SESSION_ENDED";
  }
  return (
    <I18nProvider initialLang="en" cookieName={ADMIN_LANG_COOKIE}>
      <ToastProvider>
        {user ? (
          <SuperAdmin adminId={user.userId} adminName={user.name} appUrl={process.env.APP_URL || ""} />
        ) : (
          <AccessBlocked reason={sessionEnded ? "session" : undefined} />
        )}
      </ToastProvider>
    </I18nProvider>
  );
}
