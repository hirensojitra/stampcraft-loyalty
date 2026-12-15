import type { Metadata } from "next";
import { cookies } from "next/headers";
import { I18nProvider } from "@/components/i18n-provider";
import { LANDING_LANG_COOKIE } from "@/lib/i18n";
import { ToastProvider } from "@/components/ui";
import { DemoApp } from "@/components/demo/demo-app";

export const metadata: Metadata = {
  title: "Live demo · StampCraft",
  description: "Try StampCraft as a customer and as the shop counter of Scoopy Point Ice Cream. Runs in your browser, no sign-in.",
};

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ embed?: string; view?: string }> }) {
  const { embed, view } = await searchParams;
  const lang = (await cookies()).get(LANDING_LANG_COOKIE)?.value === "gu" ? "gu" : "en";
  return (
    <I18nProvider initialLang={lang} cookieName={LANDING_LANG_COOKIE}>
      <ToastProvider>
        <DemoApp embed={embed === "1"} initialView={view === "counter" ? "counter" : "phone"} />
      </ToastProvider>
    </I18nProvider>
  );
}
