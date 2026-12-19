"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  KeyRound,
  LockKeyhole,
  MessageCircle,
  Phone,
  QrCode,
  ShieldCheck,
  Stamp,
  Store,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { contactWhatsApp, CONTACT } from "@/lib/contact";
import { isDictKey, type DictKey } from "@/lib/i18n";
import { LangToggle, useI18n } from "./i18n-provider";
import { PasswordInput } from "./account/password-input";
import { Button, Field, Input, Notice, cx } from "./ui";

type Mode = "login" | "forgot" | "reset";
type Portal = "shop" | "admin";

const POINTS: Record<Portal, { icon: LucideIcon; key: DictKey }[]> = {
  shop: [
    { icon: BellRing, key: "login.point.pin" },
    { icon: Trophy, key: "login.point.winners" },
    { icon: Users, key: "login.point.customers" },
  ],
  admin: [
    { icon: Store, key: "login.point.shops" },
    { icon: Users, key: "login.point.people" },
    { icon: MessageCircle, key: "login.point.whatsapp" },
  ],
};

// Hand-pressed angles for the decorative card.
const SEAL_ROT = [-9, 7, -4, 12, -13];

/** A small stamp card drawn on the welcome panel: five stamps in, three to go. */
function DemoCard({ dark }: { dark: boolean }) {
  return (
    <div
      aria-hidden
      className={cx(
        "w-full max-w-[19rem] rotate-[-3deg] rounded-[18px] p-4 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.55)]",
        dark ? "bg-white/[0.06] ring-1 ring-white/15" : "bg-white/95 text-ink",
      )}
    >
      <div className="flex items-center justify-between">
        <span className={cx("text-xs font-semibold uppercase tracking-[0.14em]", dark ? "text-white/60" : "text-stone")}>
          StampCraft
        </span>
        <span className={cx("num text-xs font-semibold", dark ? "text-white/70" : "text-accent")}>5 / 8</span>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2.5">
        {Array.from({ length: 8 }, (_, i) =>
          i < 5 ? (
            <span
              key={i}
              className={cx(
                "grid aspect-square place-items-center rounded-full border-[2.5px]",
                dark ? "border-white/80 bg-white/10 text-white" : "border-accent bg-accent/[0.07] text-accent",
              )}
              style={{ transform: `rotate(${SEAL_ROT[i]}deg)` }}
            >
              <Stamp className="size-[45%]" />
            </span>
          ) : (
            <span
              key={i}
              className={cx("aspect-square rounded-full border-[1.5px] border-dashed", dark ? "border-white/25" : "border-line-strong")}
            />
          ),
        )}
      </div>
    </div>
  );
}

/** Mobile number box with a fixed +91 in front. */
function PhoneInput({ id, value, onChange, autoFocus }: { id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="flex h-12 items-stretch overflow-hidden rounded-[var(--r-input,0.75rem)] border border-line bg-card transition-colors focus-within:border-ink hover:border-line-strong">
      <span className="flex items-center gap-1.5 border-r border-line bg-paper px-3 text-[15px] font-medium text-stone">
        <Phone className="size-4" aria-hidden />
        <span className="num">+91</span>
      </span>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").replace(/^91(?=\d{10})/, "").slice(0, 10))}
        inputMode="tel"
        autoComplete="username"
        placeholder="98765 43210"
        autoFocus={autoFocus}
        className="num min-w-0 flex-1 bg-transparent px-3.5 text-[16px] tracking-wide text-ink placeholder:text-muted focus:outline-none"
        required
      />
    </div>
  );
}

/** Step 1 / step 2 marker for the reset flow. */
function Steps({ step, gu }: { step: 1 | 2; gu: string }) {
  const { t } = useI18n();
  return (
    <ol className="flex items-center gap-2" aria-label={t("forgot.stepOf", { n: step })}>
      {[1, 2].map((n) => (
        <li key={n} className="flex flex-1 items-center gap-2">
          <span
            className={cx(
              "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold",
              n < step ? "bg-approve text-white" : n === step ? "bg-ink text-paper" : "border border-line-strong text-muted",
            )}
          >
            {n < step ? <Check className="size-3.5" aria-hidden /> : n}
          </span>
          <span className={cx("truncate text-xs font-medium", n === step ? "text-ink" : "text-muted", gu)}>
            {t(n === 1 ? "forgot.step1" : "forgot.step2")}
          </span>
          {n === 1 ? <span className="h-px flex-1 bg-line-strong" aria-hidden /> : null}
        </li>
      ))}
    </ol>
  );
}

/** portal "shop": counter login at /login. portal "admin": platform admin login at /super-admin/login. */
export function LoginForm({ next, portal = "shop" }: { next?: string; portal?: Portal }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const codeId = useId();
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

  const longEnough = newPassword.length >= 8;
  const matches = confirm.length > 0 && confirm === newPassword;
  const phoneShown = phone.length === 10 ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : `+91 ${phone}`;
  const linkClass = cx("text-sm font-medium text-stone underline-offset-4 hover:text-ink hover:underline", gu);

  const header = (icon: LucideIcon, title: string, subtitle: string) => {
    const Icon = icon;
    return (
      <div>
        <span
          className={cx("grid size-12 place-items-center rounded-2xl", admin ? "bg-ink text-paper" : "bg-accent/10 text-accent")}
          aria-hidden
        >
          <Icon className="size-6" />
        </span>
        <h1 className={cx("mt-4 text-[26px] font-semibold leading-tight tracking-tight", gu)}>{title}</h1>
        <p className={cx("mt-1.5 text-[15px] leading-relaxed text-stone", gu)}>{subtitle}</p>
      </div>
    );
  };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* ─── Welcome panel: a short band on phones, the left half on desktop ─── */}
      <aside
        className={cx(
          "relative overflow-hidden px-5 pb-16 pt-5 sm:px-8 lg:flex lg:flex-col lg:px-12 lg:pb-12 lg:pt-10",
          admin ? "bg-ink text-paper" : "bg-accent text-accent-ink",
        )}
      >
        <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-white/10" />
        <span aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 size-80 rounded-full bg-black/10" />

        <div className="relative flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className={cx("grid size-10 place-items-center rounded-xl", admin ? "bg-paper text-ink" : "bg-white text-accent")} aria-hidden>
              {admin ? <ShieldCheck className="size-5" /> : <Stamp className="size-5" />}
            </span>
            <span className="text-[17px] font-semibold tracking-tight">
              StampCraft
              {admin ? <span className="ml-2 rounded-full bg-white/15 px-2 py-0.5 align-middle text-xs font-semibold">Admin</span> : null}
            </span>
          </Link>
          {admin ? null : <LangToggle className="border-white/30 bg-white/10 text-inherit hover:border-white/60" />}
        </div>

        <div className="relative mt-6 lg:my-auto lg:py-10">
          <p className={cx("max-w-md text-[22px] font-semibold leading-snug sm:text-2xl lg:text-[34px] lg:leading-tight", gu)}>
            {t(admin ? "login.adminHero" : "login.hero")}
          </p>
          <ul className="mt-8 hidden flex-col gap-4 lg:flex">
            {POINTS[portal].map(({ icon: Icon, key }) => (
              <li key={key} className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15" aria-hidden>
                  <Icon className="size-5" />
                </span>
                <span className={cx("text-[15px] leading-snug opacity-90", gu)}>{t(key)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-12 hidden lg:block">
            <DemoCard dark={admin} />
          </div>
        </div>
      </aside>

      {/* ─── Form ─── */}
      <main className="relative -mt-10 px-4 pb-10 sm:px-8 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:px-12 lg:py-12">
        <div className="mx-auto w-full max-w-[26rem]">
          <div className="rounded-3xl border border-line bg-card px-5 py-7 shadow-[0_18px_40px_-28px_rgba(24,24,27,0.45)] sm:px-8 sm:py-9 lg:border-0 lg:bg-transparent lg:px-0 lg:shadow-none">
            {mode === "login" ? (
              <form onSubmit={onLogin} className="flex flex-col gap-5">
                {header(admin ? ShieldCheck : Store, t(admin ? "login.adminTitle" : "login.title"), t(admin ? "login.adminSubtitle" : "login.subtitle"))}
                <Field label={t("login.phone")}>{(id) => <PhoneInput id={id} value={phone} onChange={setPhone} />}</Field>
                <div className="flex flex-col gap-1.5">
                  <Field label={t("login.password")}>
                    {(id) => (
                      <PasswordInput id={id} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
                    )}
                  </Field>
                  <button
                    type="button"
                    className={cx("self-end py-1 text-sm font-semibold underline-offset-4 hover:underline", admin ? "text-ink" : "text-accent", gu)}
                    onClick={() => switchTo("forgot")}
                  >
                    {t("forgot.link")}
                  </button>
                </div>
                {error ? <Notice tone="error">{error}</Notice> : null}
                <Button type="submit" size="lg" block loading={busy} variant={admin ? "primary" : "accent"}>
                  <span className={cx("inline-flex items-center gap-2", gu)}>
                    {t("login.submit")}
                    <ArrowRight className="size-[18px]" aria-hidden />
                  </span>
                </Button>
              </form>
            ) : mode === "forgot" ? (
              <form onSubmit={sendCode} className="flex flex-col gap-5">
                <Steps step={1} gu={gu} />
                {header(KeyRound, t("forgot.title"), t("forgot.subtitle"))}
                <Field label={t("login.phone")}>{(id) => <PhoneInput id={id} value={phone} onChange={setPhone} autoFocus />}</Field>
                {admin ? null : (
                  <div className="flex gap-3 rounded-2xl bg-paper px-4 py-3 text-sm leading-relaxed text-stone">
                    <Users className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className={gu}>{t("forgot.staffNote")}</span>
                  </div>
                )}
                {error ? <Notice tone="error">{error}</Notice> : null}
                <Button type="submit" size="lg" block loading={busy} variant={admin ? "primary" : "accent"}>
                  <span className={cx("inline-flex items-center gap-2", gu)}>
                    <MessageCircle className="size-[18px]" aria-hidden />
                    {t("forgot.send")}
                  </span>
                </Button>
                <button type="button" className={cx(linkClass, "inline-flex items-center justify-center gap-1.5")} onClick={() => switchTo("login")}>
                  <ArrowLeft className="size-4" aria-hidden />
                  {t("forgot.back")}
                </button>
              </form>
            ) : (
              <form onSubmit={onReset} className="flex flex-col gap-5">
                <Steps step={2} gu={gu} />
                {header(LockKeyhole, t("forgot.resetTitle"), t("forgot.sent", { phone: phoneShown }))}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={codeId} className={cx("text-sm font-medium text-ink", gu)}>
                    {t("forgot.code")}
                  </label>
                  <Input
                    id={codeId}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="• • • • • •"
                    autoFocus
                    className="num h-14 text-center text-2xl font-semibold tracking-[0.5em]"
                    required
                  />
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button type="button" className={linkClass} onClick={() => switchTo("forgot")}>
                      {t("forgot.changeNumber")}
                    </button>
                    <button
                      type="button"
                      className={cx(linkClass, "disabled:cursor-default disabled:text-muted disabled:no-underline")}
                      disabled={resendIn > 0 || busy}
                      onClick={() => void sendCode()}
                    >
                      {resendIn > 0 ? t("verify.resendIn", { s: resendIn }) : t("forgot.resend")}
                    </button>
                  </div>
                </div>
                <Field label={t("password.new")}>
                  {(id) => (
                    <PasswordInput id={id} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
                  )}
                </Field>
                <Field label={t("password.confirm")}>
                  {(id) => <PasswordInput id={id} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={8} required />}
                </Field>
                <ul className="-mt-2 flex flex-col gap-1.5 text-sm">
                  {[
                    { ok: longEnough, key: "password.rule" as DictKey },
                    { ok: matches, key: "password.matchRule" as DictKey },
                  ].map(({ ok, key }) => (
                    <li key={key} className={cx("flex items-center gap-2", ok ? "text-approve" : "text-muted", gu)}>
                      <span className={cx("grid size-4 place-items-center rounded-full", ok ? "bg-approve text-white" : "border border-line-strong")}>
                        {ok ? <Check className="size-3" aria-hidden /> : null}
                      </span>
                      {t(key)}
                    </li>
                  ))}
                </ul>
                {error ? <Notice tone="error">{error}</Notice> : null}
                <Button type="submit" size="lg" block loading={busy} variant={admin ? "primary" : "accent"}>
                  <span className={cx("inline-flex items-center gap-2", gu)}>
                    {t("forgot.save")}
                    <ArrowRight className="size-[18px]" aria-hidden />
                  </span>
                </Button>
              </form>
            )}
          </div>

          {/* ─── Help ─── */}
          <div className="mt-6 flex flex-col gap-3 px-1 text-sm text-stone">
            {admin ? (
              <p className={gu}>
                {t("login.notAdmin")}{" "}
                <Link href="/login" className="font-medium text-ink underline underline-offset-4">
                  {t("login.toCounter")}
                </Link>
              </p>
            ) : (
              <p className={cx("flex items-start gap-2.5", gu)}>
                <QrCode className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t("login.customerNote")}
              </p>
            )}
            <p className={cx("flex items-start gap-2.5", gu)}>
              <MessageCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {t("login.help")}{" "}
                <a
                  href={contactWhatsApp("Hi, I need help signing in to StampCraft.")}
                  target="_blank"
                  rel="noreferrer"
                  className="num font-medium text-ink underline underline-offset-4"
                >
                  {CONTACT.display}
                </a>
              </span>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
