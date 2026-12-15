"use client";

import { useI18n } from "../i18n-provider";
import { Button, cx } from "../ui";

export function AccessBlocked() {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.href = "/login";
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
      <div className="ticket px-6 py-8">
        <h1 className={cx("text-xl font-semibold", gu)}>{t("access.title")}</h1>
        <p className={cx("mt-2 text-[15px] leading-relaxed text-stone", gu)}>{t("access.body")}</p>
        <Button className="mt-6" onClick={() => void signOut()}>
          <span className={gu}>{t("common.signOut")}</span>
        </Button>
      </div>
    </main>
  );
}
