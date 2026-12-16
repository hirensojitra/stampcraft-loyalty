"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import type { StaffMember } from "@/lib/types";
import { useI18n } from "../i18n-provider";
import { Button, Field, Input, Notice, Sheet, Switch, cx, useToast } from "../ui";

export function StaffManager() {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";

  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", password: "" });
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<StaffMember | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const describe = (err: unknown) => (err instanceof ApiError ? (err.dictKey ? t(err.dictKey) : err.message) : t("err.generic"));

  const load = useCallback(async () => {
    const res = await api<{ staff: StaffMember[] }>("/api/merchant/staff");
    setStaff(res.staff);
  }, []);

  useEffect(() => {
    load().catch(() => setStaff([]));
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    setError(null);
    try {
      await api("/api/merchant/staff", { body: form });
      setForm({ name: "", phone: "", password: "" });
      toast(t("staff.added"), "success");
      await load();
    } catch (err) {
      setError(describe(err));
    } finally {
      setAdding(false);
    }
  }

  async function setActive(member: StaffMember, isActive: boolean) {
    setStaff((list) => list?.map((m) => (m.id === member.id ? { ...m, isActive } : m)) ?? list);
    try {
      await api(`/api/merchant/staff/${member.id}`, { method: "PATCH", body: { isActive } });
      toast(t("staff.updated"), "success");
    } catch (err) {
      toast(describe(err), "error");
      void load();
    }
  }

  async function resetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetFor) return;
    setResetBusy(true);
    setResetError(null);
    try {
      await api(`/api/merchant/staff/${resetFor.id}`, { method: "PATCH", body: { password: newPassword } });
      toast(t("staff.updated"), "success");
      setResetFor(null);
      setNewPassword("");
    } catch (err) {
      setResetError(describe(err));
    } finally {
      setResetBusy(false);
    }
  }

  const members = staff?.filter((m) => m.role === "STAFF") ?? [];
  const owners = staff?.filter((m) => m.role === "SHOP_OWNER") ?? [];

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section>
        <h1 className={cx("text-2xl font-semibold tracking-tight", gu)}>{t("staff.title")}</h1>
        <p className={cx("mt-2 max-w-xl text-[15px] leading-relaxed text-stone", gu)}>{t("staff.hint")}</p>

        <ul className="mt-6 divide-y divide-line rounded-[var(--radius-ticket)] border border-line bg-card">
          {staff === null ? (
            <li className={cx("px-5 py-6 text-stone", gu)}>{t("common.loading")}</li>
          ) : (
            <>
              {owners.map((m) => (
                <li key={m.id} className="flex items-center gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.name}</p>
                    <p className="num text-sm text-stone">{formatPhone(m.phone)}</p>
                  </div>
                  <span className={cx("rounded-full border border-line-strong px-2.5 py-1 text-xs font-medium", gu)}>
                    {t("staff.owner")}
                  </span>
                </li>
              ))}
              {members.length === 0 ? (
                <li className={cx("px-5 py-6 text-[15px] text-stone", gu)}>{t("staff.empty")}</li>
              ) : (
                members.map((m) => (
                  <li key={m.id} className={cx("flex flex-wrap items-center gap-3 px-5 py-4", !m.isActive && "opacity-60")}>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{m.name}</p>
                      <p className="num text-sm text-stone">{formatPhone(m.phone)}</p>
                    </div>
                    <Button variant="ghost" size="sm" className="h-11" onClick={() => setResetFor(m)}>
                      <KeyRound className="size-4" aria-hidden />
                      <span className={gu}>{t("staff.resetPassword")}</span>
                    </Button>
                    <div className="flex items-center gap-2">
                      <span className={cx("text-sm text-stone", gu)}>{m.isActive ? t("common.active") : t("common.inactive")}</span>
                      <Switch
                        checked={m.isActive}
                        onChange={(v) => void setActive(m, v)}
                        label={m.isActive ? t("staff.disable") : t("staff.enable")}
                      />
                    </div>
                  </li>
                ))
              )}
            </>
          )}
        </ul>
      </section>

      <form onSubmit={add} className="ticket flex flex-col gap-4 self-start p-5">
        <h2 className={cx("text-lg font-semibold", gu)}>{t("staff.add")}</h2>
        <Field label={t("staff.name")}>
          {(id) => (
            <Input id={id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={60} />
          )}
        </Field>
        <Field label={t("staff.phone")}>
          {(id) => (
            <Input
              id={id}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              inputMode="tel"
              className="num"
              required
            />
          )}
        </Field>
        <Field label={t("staff.password")} hint={t("staff.passwordHint")}>
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              minLength={8}
            />
          )}
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" loading={adding}>
          <UserPlus className="size-4" aria-hidden />
          <span className={gu}>{t("staff.add")}</span>
        </Button>
      </form>

      <Sheet
        open={Boolean(resetFor)}
        onClose={() => {
          setResetFor(null);
          setNewPassword("");
          setResetError(null);
        }}
        title={`${t("staff.resetPassword")}: ${resetFor?.name ?? ""}`}
        closeLabel={t("common.close")}
      >
        <form onSubmit={resetPassword} className="flex flex-col gap-4">
          <Field label={t("staff.password")} hint={t("staff.passwordHint")}>
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
              />
            )}
          </Field>
          {resetError ? <Notice tone="error">{resetError}</Notice> : null}
          <Button type="submit" size="lg" loading={resetBusy} disabled={newPassword.length < 8}>
            <span className={gu}>{t("common.save")}</span>
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
