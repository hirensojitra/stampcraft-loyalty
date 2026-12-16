"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatPhone, normalizeIndianPhone } from "@/lib/phone";
import type { CustomerView } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Field, Input, Notice, cx } from "../ui";

export function VerifyForm({ slug, onVerified }: { slug: string; onVerified: (view: CustomerView) => void }) {
  const { t, lang } = useI18n();
  const [step, setStep] = useState<"details" | "otp">("details");
  const [phoneInput, setPhoneInput] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const otpRef = useRef<HTMLInputElement>(null);

  const phone = normalizeIndianPhone(phoneInput);
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    if (step !== "otp") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [step]);

  useEffect(() => {
    if (step === "otp") otpRef.current?.focus();
  }, [step]);

  const describe = (err: unknown) => {
    if (err instanceof ApiError) {
      const base = err.dictKey ? t(err.dictKey) : err.message;
      if (err.code === "OTP_INVALID" && typeof err.data.attemptsLeft === "number") {
        return `${base} ${t("verify.attemptsLeft", { n: err.data.attemptsLeft })}`;
      }
      return base;
    }
    return t("err.generic");
  };

  async function sendCode() {
    if (!phone) {
      setError(t("err.INVALID_PHONE"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ resendIn: number }>("/api/public/otp/send", { body: { slug, phone, lang } });
      setResendAt(Date.now() + res.resendIn * 1000);
      setNow(Date.now());
      setOtp("");
      setStep("otp");
    } catch (err) {
      if (err instanceof ApiError && err.code === "OTP_COOLDOWN" && typeof err.data.retryAfter === "number") {
        // A code is already on its way; let the customer enter it.
        setResendAt(Date.now() + err.data.retryAfter * 1000);
        setNow(Date.now());
        setStep("otp");
      } else {
        setError(describe(err));
      }
    } finally {
      setBusy(false);
    }
  }

  async function verify(code: string) {
    if (!phone || code.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const view = await api<CustomerView>("/api/public/otp/verify", { body: { slug, phone, otp: code } });
      onVerified(view);
    } catch (err) {
      setError(describe(err));
      setOtp("");
      otpRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  const gu = lang === "gu" ? "font-gu" : "";

  if (step === "otp" && phone) {
    return (
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void verify(otp);
        }}
      >
        <div>
          <h2 className={cx("text-xl font-semibold", gu)}>{t("verify.otpTitle")}</h2>
          <p className={cx("mt-1.5 text-[15px] leading-relaxed text-stone", gu)}>
            {t("verify.otpSent", { phone: formatPhone(phone) })}
          </p>
        </div>

        <input
          ref={otpRef}
          value={otp}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setOtp(v);
            if (v.length === 6) void verify(v);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          aria-label={t("verify.otpTitle")}
          placeholder="••••••"
          disabled={busy}
          className="num h-16 w-full rounded-2xl border border-line bg-card text-center text-[28px] font-semibold tracking-[0.5em] text-ink placeholder:text-line-strong focus:border-ink focus:outline-none"
        />

        {error ? <Notice tone="error">{error}</Notice> : null}

        <Button type="submit" size="lg" variant="accent" block loading={busy} disabled={otp.length !== 6}>
          <span className={gu}>{busy ? t("verify.verifying") : t("verify.verify")}</span>
        </Button>

        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            className={cx("h-11 text-stone underline-offset-4 hover:text-ink hover:underline", gu)}
            onClick={() => {
              setStep("details");
              setError(null);
            }}
          >
            {t("verify.change")}
          </button>
          <button
            type="button"
            disabled={resendIn > 0 || busy}
            onClick={() => void sendCode()}
            className={cx(
              "h-11 font-medium underline-offset-4 disabled:text-muted",
              resendIn > 0 ? "" : "text-ink hover:underline",
              gu,
            )}
          >
            {resendIn > 0 ? t("verify.resendIn", { s: resendIn }) : t("verify.resend")}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void sendCode();
      }}
    >
      <div>
        <h2 className={cx("text-xl font-semibold", gu)}>{t("verify.title")}</h2>
        <p className={cx("mt-1.5 text-[15px] leading-relaxed text-stone", gu)}>{t("verify.subtitle")}</p>
      </div>

      <Field label={t("verify.phone")}>
        {(id) => (
          <div className="flex h-12 items-stretch overflow-hidden rounded-xl border border-line bg-card focus-within:border-ink">
            <span className="num flex items-center border-r border-line bg-paper px-3.5 text-[15px] text-stone">+91</span>
            <input
              id={id}
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value.replace(/[^\d\s]/g, "").slice(0, 12))}
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="98765 43210"
              required
              className="num min-w-0 flex-1 bg-transparent px-3.5 text-[17px] tracking-wide text-ink placeholder:text-muted focus:outline-none"
            />
          </div>
        )}
      </Field>

      {error ? <Notice tone="error">{error}</Notice> : null}

      <Button type="submit" size="lg" variant="accent" block loading={busy} disabled={!phone}>
        <MessageCircle className="size-5" aria-hidden />
        <span className={gu}>{busy ? t("verify.sending") : t("verify.send")}</span>
      </Button>

      <p className={cx("text-center text-sm text-stone", gu)}>{t("verify.privacy")}</p>
    </form>
  );
}

/** Shown once, after the code is verified, to a customer this shop has not met before. */
export function NameForm({ slug, onSaved }: { slug: string; onSaved: (view: CustomerView) => void }) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => ref.current?.focus(), []);

  async function save() {
    if (name.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(await api<CustomerView>(`/api/public/shops/${slug}/profile`, { body: { name: name.trim() } }));
    } catch (err) {
      setError(err instanceof ApiError && err.dictKey ? t(err.dictKey) : t("err.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div>
        <h2 className={cx("text-xl font-semibold", gu)}>{t("verify.nameTitle")}</h2>
        <p className={cx("mt-1.5 text-[15px] leading-relaxed text-stone", gu)}>{t("verify.nameSubtitle")}</p>
      </div>
      <Field label={t("verify.name")}>
        {(id) => (
          <Input
            ref={ref}
            id={id}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            placeholder={t("verify.namePlaceholder")}
            required
            minLength={2}
            maxLength={60}
          />
        )}
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" size="lg" variant="accent" block loading={busy} disabled={name.trim().length < 2}>
        <span className={gu}>{t("verify.nameContinue")}</span>
        <ArrowRight className="size-5" aria-hidden />
      </Button>
    </form>
  );
}
