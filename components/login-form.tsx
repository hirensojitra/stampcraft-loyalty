"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api-client";
import { isDictKey } from "@/lib/i18n";
import { LangToggle, useI18n } from "./i18n-provider";
import { PasswordInput } from "./account/password-input";
import { Button, Field, Input, Notice, cx } from "./ui";

type Mode = "login" | "forgot" | "reset";

/** portal "shop": counter login at /login. portal "admin": platform admin login at /super-admin/login. */
export function LoginForm({ next, portal = "shop" }: { next?: string; portal?: "shop" | "admin" }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gu = lang === "gu" ? "font-gu" : "";
  const admin = portal === "admin";

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  function showError(err: unknown) {
    if (err instanceof ApiError) {
      const loginKey = `login.${err.code}`;
      setError(isDictKey(loginKey) ? t(loginKey) : err.dictKey ? t(err.dictKey) : err.message);
    } else {
      setError(t("err.generic"));
    }
  }

  function goHome(redirect: string) {
    router.replace(next && next.startsWith(redirect) ? next : redirect);
    router.refresh();
  }

  function switchTo(m: Mode) {
    setMode(m);
    setError(null);
  }

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ redirect: string }>("/api/auth/login", { body: { phone, password, portal } });
      goHome(res.redirect);
    } catch (err) {
      showError(err);
      setBusy(false);
    }
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ resendIn: number }>("/api/auth/forgot/send", { body: { phone, portal, lang } });
      setResendIn(res.resendIn);
      setCode("");
      setMode("reset");
    } catch (err) {
      showError(err);
    }
    setBusy(false);
  }

  async function onReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirm) {
      setError(t("password.mismatch"));
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ redirect: string }>("/api/auth/forgot/reset", { body: { phone, portal, code, password: newPassword } });
      goHome(res.redirect);
    } catch (err) {
      showError(err);
      setBusy(false);
    }
  }

  const phoneField = (
    <Field label={t("login.phone")}>
      {(id) => (
        <Input id={id} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="username" className="num" required />
      )}
    </Field>
  );

  const linkClass = cx("self-center text-sm font-medium text-stone underline-offset-4 hover:text-ink hover:underline", gu);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col px-5 pt-5">
      <div className="flex items-center justify-between">
        <span className="text-[15px] font-semibold">StampCraft{admin ? " Admin" : ""}</span>
        {admin ? null : <LangToggle />}
      </div>

      {mode === "login" ? (
        <form onSubmit={onLogin} className="ticket mt-14 flex flex-col gap-5 px-6 py-7">
          <div>
            <h1 className={cx("text-xl font-semibold", gu)}>{t(admin ? "login.adminTitle" : "login.title")}</h1>
            <p className={cx("mt-1 text-[15px] text-stone", gu)}>{t(admin ? "login.adminSubtitle" : "login.subtitle")}</p>
          </div>
          {phoneField}
          <Field label={t("login.password")}>
            {(id) => (
              <PasswordInput id={id} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            )}
          </Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" size="lg" block loading={busy}>
            <span className={gu}>{t("login.submit")}</span>
          </Button>
          <button type="button" className={linkClass} onClick={() => switchTo("forgot")}>
            {t("forgot.link")}
          </button>
        </form>
      ) : mode === "forgot" ? (
        <form onSubmit={sendCode} className="ticket mt-14 flex flex-col gap-5 px-6 py-7">
          <div>
            <h1 className={cx("text-xl font-semibold", gu)}>{t("forgot.title")}</h1>
            <p className={cx("mt-1 text-[15px] text-stone", gu)}>{t("forgot.subtitle")}</p>
          </div>
          {phoneField}
          {admin ? null : <Notice className={gu}>{t("forgot.staffNote")}</Notice>}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" size="lg" block loading={busy}>
            <span className={gu}>{t("forgot.send")}</span>
          </Button>
          <button type="button" className={linkClass} onClick={() => switchTo("login")}>
            {t("forgot.back")}
          </button>
        </form>
      ) : (
        <form onSubmit={onReset} className="ticket mt-14 flex flex-col gap-5 px-6 py-7">
          <div>
            <h1 className={cx("text-xl font-semibold", gu)}>{t("forgot.resetTitle")}</h1>
            <p className={cx("mt-1 text-[15px] text-stone", gu)}>{t("forgot.sent", { phone: `+91 ${phone}` })}</p>
          </div>
          <Field label={t("forgot.code")}>
            {(id) => (
              <Input
                id={id}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                className="num tracking-[0.3em]"
                required
              />
            )}
          </Field>
          <Field label={t("password.new")} hint={t("password.rule")}>
            {(id) => (
              <PasswordInput id={id} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
            )}
          </Field>
          <Field label={t("password.confirm")}>
            {(id) => <PasswordInput id={id} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={8} required />}
          </Field>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" size="lg" block loading={busy}>
            <span className={gu}>{t("forgot.save")}</span>
          </Button>
          <div className="flex items-center justify-between gap-3">
            <button type="button" className={linkClass} onClick={() => switchTo("forgot")}>
              {t("forgot.changeNumber")}
            </button>
            <button type="button" className={linkClass} disabled={resendIn > 0 || busy} onClick={() => void sendCode()}>
              {resendIn > 0 ? t("verify.resendIn", { s: resendIn }) : t("forgot.resend")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
