"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translate, type DictKey, type Lang } from "@/lib/i18n";

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggle: () => void;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
  initialLang,
  cookieName,
  children,
}: {
  initialLang: Lang;
  cookieName: string;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback(
    (next: Lang) => {
      setLangState(next);
      document.cookie = `${cookieName}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    },
    [cookieName],
  );

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      toggle: () => setLang(lang === "gu" ? "en" : "gu"),
      t: (key, vars) => translate(lang, key, vars),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}

export function LangToggle({ className = "" }: { className?: string }) {
  const { t, toggle, lang } = useI18n();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t("lang.switchLabel")}
      className={`inline-flex h-11 min-w-11 items-center justify-center rounded-full border border-line bg-card px-4 text-sm font-medium text-ink transition-colors hover:border-line-strong ${
        lang === "en" ? "font-gu" : ""
      } ${className}`}
    >
      {t("lang.switchTo")}
    </button>
  );
}
