"use client";

import { useState } from "react";
import { ApiError, api } from "@/lib/api-client";
import { useI18n } from "../i18n-provider";
import { Button, Field, Notice, Sheet, cx, useToast } from "../ui";
import { PasswordInput } from "./password-input";

/** "Change password" sheet for a signed-in owner, staff member or super admin. */
export function ChangePasswordSheet({ open, onClose, portal }: { open: boolean; onClose: () => void; portal: "shop" | "admin" }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setCurrent("");
    setPassword("");
    setConfirm("");
    setError(null);
    onClose();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError(t("password.mismatch"));
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/password", { body: { portal, current, password } });
      toast(t("password.changed"), "success");
      close();
    } catch (err) {
      setError(err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));
    }
    setBusy(false);
  }

  return (
    <Sheet open={open} onClose={close} title={t("password.changeTitle")} closeLabel={t("common.close")}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label={t("password.current")}>
          {(id) => <PasswordInput id={id} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />}
        </Field>
        <Field label={t("password.new")} hint={t("password.rule")}>
          {(id) => (
            <PasswordInput id={id} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
          )}
        </Field>
        <Field label={t("password.confirm")}>
          {(id) => <PasswordInput id={id} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={8} required />}
        </Field>
        <p className={cx("text-sm text-stone", gu)}>{t("password.othersSignedOut")}</p>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" block loading={busy}>
          <span className={gu}>{t("password.save")}</span>
        </Button>
      </form>
    </Sheet>
  );
}
