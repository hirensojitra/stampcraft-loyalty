import type { Metadata } from "next";
import { I18nProvider } from "@/components/i18n-provider";
import { LoginForm } from "@/components/login-form";
import { ADMIN_LANG_COOKIE } from "@/lib/i18n";

export const metadata: Metadata = { title: "Admin sign in | StampCraft", robots: { index: false } };

// Platform admin login. Lives outside the (panel) group so the panel's access check does not wrap it.
export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/super-admin") && !next.startsWith("/super-admin/login") ? next : undefined;
  return (
    <I18nProvider initialLang="en" cookieName={ADMIN_LANG_COOKIE}>
      <LoginForm portal="admin" next={safeNext} />
    </I18nProvider>
  );
}
