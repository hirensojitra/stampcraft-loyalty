import { cookies } from "next/headers";
import { I18nProvider } from "@/components/i18n-provider";
import { ToastProvider } from "@/components/ui";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { CUSTOMER_LANG_COOKIE } from "@/lib/i18n";

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const lang = store.get(CUSTOMER_LANG_COOKIE)?.value === "en" ? "en" : "gu";
  return (
    <I18nProvider initialLang={lang} cookieName={CUSTOMER_LANG_COOKIE}>
      <ToastProvider>
        <ServiceWorkerRegister />
        {children}
      </ToastProvider>
    </I18nProvider>
  );
}
