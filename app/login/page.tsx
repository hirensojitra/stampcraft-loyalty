import type { Metadata } from "next";
import { cookies } from "next/headers";
import { I18nProvider } from "@/components/i18n-provider";
import { LoginForm } from "@/components/login-form";
import { ADMIN_LANG_COOKIE } from "@/lib/i18n";

export const metadata: Metadata = { title: "Sign in | StampCraft", manifest: "/merchant.webmanifest" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const store = await cookies();
  const lang = store.get(ADMIN_LANG_COOKIE)?.value === "gu" ? "gu" : "en";
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;
  return (
    <I18nProvider initialLang={lang} cookieName={ADMIN_LANG_COOKIE}>
      <LoginForm next={safeNext} />
    </I18nProvider>
  );
}
