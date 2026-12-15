"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api-client";
import { isDictKey } from "@/lib/i18n";
import { LangToggle, useI18n } from "./i18n-provider";
import { Button, Field, Input, Notice, cx } from "./ui";

export function LoginForm({ next }: { next?: string }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const gu = lang === "gu" ? "font-gu" : "";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ redirect: string }>("/api/auth/login", { body: { phone, password } });
      const target = next && (res.redirect === "/super-admin" ? next.startsWith("/super-admin") : next.startsWith("/admin")) ? next : res.redirect;
      router.replace(target);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        const loginKey = `login.${err.code}`;
        setError(isDictKey(loginKey) ? t(loginKey) : err.dictKey ? t(err.dictKey) : err.message);
      } else {
        setError(t("err.generic"));
      }
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col px-5 pt-5">
      <div className="flex items-center justify-between">
        <span className="text-[15px] font-semibold">StampCraft</span>
        <LangToggle />
      </div>
      <form onSubmit={onSubmit} className="ticket mt-14 flex flex-col gap-5 px-6 py-7">
        <div>
          <h1 className={cx("text-xl font-semibold", gu)}>{t("login.title")}</h1>
          <p className={cx("mt-1 text-[15px] text-stone", gu)}>{t("login.subtitle")}</p>
        </div>
        <Field label={t("login.phone")}>
          {(id) => (
            <Input
              id={id}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoComplete="username"
              className="num"
              required
            />
          )}
        </Field>
        <Field label={t("login.password")}>
          {(id) => (
            <Input
              id={id}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          )}
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" block loading={busy}>
          <span className={gu}>{t("login.submit")}</span>
        </Button>
      </form>
    </div>
  );
}
