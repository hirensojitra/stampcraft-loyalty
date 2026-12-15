"use client";

import { LangToggle, useI18n } from "../i18n-provider";
import { cx } from "../ui";

export function ShopPaused() {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-5">
      <div className="flex justify-end">
        <LangToggle />
      </div>
      <div className="ticket mt-16 px-6 py-8">
        <h1 className={cx("text-xl font-semibold", gu)}>{t("shop.inactiveTitle")}</h1>
        <p className={cx("mt-2 text-[15px] leading-relaxed text-stone", gu)}>{t("shop.inactiveBody")}</p>
      </div>
    </div>
  );
}
