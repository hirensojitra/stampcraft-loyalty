"use client";

import { useI18n } from "../i18n-provider";
import { Button, cx } from "../ui";

/** Shown when the account or shop is disabled, or (reason "session") the sign-in was ended. */
export function AccessBlocked({ reason, portal = "shop" }: { reason?: "session"; portal?: "shop" | "admin" }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const session = reason === "session";
  async function signOut() {
    const login = portal === "admin" ? "/super-admin/login" : "/login";
    await fetch(`/api/auth/logout?portal=${portal}`, { method: "POST" }).catch(() => undefined);
    window.location.href = session ? `${login}?next=${encodeURIComponent(window.location.pathname)}` : login;
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
      <div className="ticket px-6 py-8">
        <h1 className={cx("text-xl font-semibold", gu)}>{t(session ? "access.sessionTitle" : "access.title")}</h1>
        <p className={cx("mt-2 text-[15px] leading-relaxed text-stone", gu)}>{t(session ? "access.sessionBody" : "access.body")}</p>
        <Button className="mt-6" onClick={() => void signOut()}>
          <span className={gu}>{t(session ? "access.signInAgain" : "common.signOut")}</span>
        </Button>
      </div>
    </main>
  );
}
