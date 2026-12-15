import type { Metadata } from "next";
import { cookies } from "next/headers";
import { I18nProvider } from "@/components/i18n-provider";
import { Landing } from "@/components/landing/landing";
import { LANDING_LANG_COOKIE } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "StampCraft · Digital loyalty stamp cards for local shops",
  description:
    "Customers scan your counter QR and collect stamps on their phone. No app to install. Accept each stamp in one tap, send WhatsApp reward alerts, and know your regulars. Try the live demo.",
  openGraph: {
    title: "StampCraft · Paper stamp cards get lost. StampCraft cards don't.",
    description: "Digital loyalty stamp cards for local shops, in Gujarati and English. Try the live demo.",
    type: "website",
  },
};

export default async function Home() {
  const lang = (await cookies()).get(LANDING_LANG_COOKIE)?.value === "gu" ? "gu" : "en";
  return (
    <I18nProvider initialLang={lang} cookieName={LANDING_LANG_COOKIE}>
      <Landing />
    </I18nProvider>
  );
}
