"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, PlugZap, Send, XCircle } from "lucide-react";
import { ApiError, api } from "@/lib/api-client";
import { Button, Field, Input, Notice, Switch, cx, useToast } from "../ui";

interface Settings {
  source: "database" | "environment";
  mockMode: boolean;
  graphVersion: string;
  phoneNumberId: string;
  businessAccountId: string;
  tokenSet: boolean;
  tokenLast4: string | null;
  tokenUnreadable: boolean;
  otpTemplateName: string;
  otpLangEn: string;
  otpLangGu: string;
  otpTemplateNameGu: string;
  rewardAlertsEnabled: boolean;
  rewardTemplateName: string;
  rewardTemplateLang: string;
  updatedAt: string | null;
}

interface Usage {
  since: string;
  totals: { kind: "OTP" | "REWARD" | "TEST"; status: "SENT" | "MOCK" | "FAILED" | "LIMITED"; count: number }[];
  perShop: { shopId: string; name: string; otp: number; reward: number; failed: number; limited: number }[];
  recentFailures: { id: string; kind: string; shop: string | null; phoneLast4: string | null; error: string | null; at: string }[];
}

interface CheckResult {
  ok: boolean;
  phone: { displayNumber: string; verifiedName: string; quality: string | null } | null;
  templates: { name: string; language: string; status: string }[] | null;
  problems: string[];
}

type Form = Omit<Settings, "source" | "tokenSet" | "tokenLast4" | "tokenUnreadable" | "updatedAt">;

function toForm(s: Settings): Form {
  const { source: _s, tokenSet: _t, tokenLast4: _l, tokenUnreadable: _u, updatedAt: _a, ...form } = s;
  return form;
}

const fmt = (n: number) => n.toLocaleString("en-IN");

function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-[var(--radius-ticket)] border border-line bg-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-[15px] font-medium">{label}</p>
        <p className="mt-0.5 text-sm text-stone">{hint}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

export function WhatsAppSettings() {
  const toast = useToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [token, setToken] = useState("");
  const [clearToken, setClearToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [testPhone, setTestPhone] = useState("");
  const [testKind, setTestKind] = useState<"otp" | "reward">("otp");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await api<{ settings: Settings; usage: Usage }>("/api/super/whatsapp");
    setSettings(res.settings);
    setForm(toForm(res.settings));
    setUsage(res.usage);
  }, []);

  useEffect(() => {
    load().catch(() => setError("Could not load WhatsApp settings"));
  }, [load]);

  if (!settings || !form) {
    return <p className="py-10 text-center text-stone">{error ?? "Loading…"}</p>;
  }

  const set = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(settings)) || token.trim() !== "" || clearToken;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api<{ settings: Settings }>("/api/super/whatsapp", {
        method: "PUT",
        body: { ...form, ...(token.trim() ? { accessToken: token.trim() } : {}), ...(clearToken ? { clearAccessToken: true } : {}) },
      });
      setSettings(res.settings);
      setForm(toForm(res.settings));
      setToken("");
      setClearToken(false);
      setCheck(null);
      toast("WhatsApp settings saved", "success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the settings");
    } finally {
      setSaving(false);
    }
  }

  async function runCheck() {
    setChecking(true);
    try {
      setCheck(await api<CheckResult>("/api/super/whatsapp/check", { method: "POST" }));
    } catch (err) {
      setCheck({ ok: false, phone: null, templates: null, problems: [err instanceof ApiError ? err.message : "Check failed"] });
    } finally {
      setChecking(false);
    }
  }

  async function sendTest(e: React.FormEvent) {
    e.preventDefault();
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api<{ status: "SENT" | "MOCK" }>("/api/super/whatsapp/test", { body: { phone: testPhone, kind: testKind } });
      setTestResult(
        res.status === "MOCK"
          ? { tone: "success", text: "Mock mode: the message was printed in the server log, not sent." }
          : { tone: "success", text: "Sent. Check WhatsApp on that phone." },
      );
    } catch (err) {
      setTestResult({ tone: "error", text: err instanceof ApiError ? err.message : "Could not send the test message" });
    } finally {
      setTesting(false);
      void load().catch(() => undefined);
    }
  }

  const total = (kind: string, statuses: string[]) =>
    usage?.totals.filter((t) => t.kind === kind && statuses.includes(t.status)).reduce((a, t) => a + t.count, 0) ?? 0;
  const unsaved = dirty && settings.source === "database";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">WhatsApp</h1>
        <span
          className={cx(
            "rounded-full border px-3 py-1 text-sm font-medium",
            settings.mockMode ? "border-[#efdcb8] bg-warn-soft text-[#7a4a0c]" : "border-[#cfe2d7] bg-approve-soft text-approve",
          )}
        >
          {settings.mockMode ? "Mock mode: nothing is sent" : "Live"}
        </span>
      </div>

      {settings.source === "environment" ? (
        <Notice tone="warn">
          These values come from the server&apos;s .env file. Saving here stores them in the database, and from then on this page is
          what counts. A token already in .env carries over.
        </Notice>
      ) : null}
      {settings.tokenUnreadable ? (
        <Notice tone="error">
          The saved access token can&apos;t be decrypted, probably because SETTINGS_ENCRYPTION_KEY or JWT_SECRET changed. Enter the
          token again.
        </Notice>
      ) : null}

      <form onSubmit={save} className="flex flex-col gap-6">
        <Card title="Sending">
          <div className="flex flex-col gap-5">
            <ToggleRow
              label="Live sending"
              hint="Off = mock mode: codes and alerts are printed in the server log instead of being sent. Customers can't verify while this is off."
              checked={!form.mockMode}
              onChange={(v) => set({ mockMode: !v })}
            />
          </div>
        </Card>

        <Card title="Meta Cloud API">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone number ID" hint="WhatsApp Manager › API setup.">
              {(id) => <Input id={id} className="num" inputMode="numeric" value={form.phoneNumberId} onChange={(e) => set({ phoneNumberId: e.target.value.trim() })} />}
            </Field>
            <Field label="WhatsApp Business Account ID" optional="optional" hint="Needed to check template approval.">
              {(id) => (
                <Input id={id} className="num" inputMode="numeric" value={form.businessAccountId} onChange={(e) => set({ businessAccountId: e.target.value.trim() })} />
              )}
            </Field>
            <Field
              label="Access token"
              className="sm:col-span-2"
              hint={
                clearToken
                  ? "The saved token will be removed when you save."
                  : settings.tokenSet
                    ? `Saved token ends in ${settings.tokenLast4 ?? "????"}. Leave empty to keep it.`
                    : "Permanent System User token with whatsapp_business_messaging. Stored encrypted; never shown again."
              }
            >
              {(id) => (
                <Input
                  id={id}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={token}
                  onChange={(e) => {
                    setToken(e.target.value);
                    setClearToken(false);
                  }}
                  placeholder={settings.tokenSet ? `•••• ${settings.tokenLast4 ?? ""}` : "EAAG…"}
                />
              )}
            </Field>
            <Field label="Graph API version">
              {(id) => <Input id={id} className="num" value={form.graphVersion} onChange={(e) => set({ graphVersion: e.target.value.trim() })} />}
            </Field>
            {settings.tokenSet && !clearToken ? (
              <div className="flex items-end">
                <Button variant="ghost" onClick={() => { setClearToken(true); setToken(""); }}>
                  Remove saved token
                </Button>
              </div>
            ) : null}
          </div>
        </Card>

        <Card title="Customer verification (OTP)">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Authentication template" className="sm:col-span-3" hint="Approved template with a Copy code button. Used for English, and for Gujarati unless a Gujarati template is set below.">
              {(id) => <Input id={id} value={form.otpTemplateName} onChange={(e) => set({ otpTemplateName: e.target.value.trim() })} />}
            </Field>
            <Field label="English language code">
              {(id) => <Input id={id} value={form.otpLangEn} onChange={(e) => set({ otpLangEn: e.target.value.trim() })} />}
            </Field>
            <Field label="Gujarati language code">
              {(id) => <Input id={id} value={form.otpLangGu} onChange={(e) => set({ otpLangGu: e.target.value.trim() })} />}
            </Field>
            <Field
              label="Gujarati template"
              optional="optional"
              className="sm:col-span-3"
              hint="Only if Gujarati codes use a separately named template, e.g. stampcraft_otp_gu. Leave empty to use the template above in Gujarati."
            >
              {(id) => (
                <Input id={id} value={form.otpTemplateNameGu} placeholder={form.otpTemplateName} onChange={(e) => set({ otpTemplateNameGu: e.target.value.trim() })} />
              )}
            </Field>
          </div>
        </Card>

        <Card title="Reward alerts">
          <div className="flex flex-col gap-5">
            <ToggleRow
              label="Send reward alerts"
              hint="Messages a customer when an approved stamp unlocks a reward. Each shop can be limited or switched off under Shops, and owners can turn it off for their shop."
              checked={form.rewardAlertsEnabled}
              onChange={(v) => set({ rewardAlertsEnabled: v })}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Utility template" className="sm:col-span-2" hint="Body variables: {{1}} customer, {{2}} reward, {{3}} shop.">
                {(id) => <Input id={id} value={form.rewardTemplateName} onChange={(e) => set({ rewardTemplateName: e.target.value.trim() })} />}
              </Field>
              <Field label="Language code">
                {(id) => <Input id={id} value={form.rewardTemplateLang} onChange={(e) => set({ rewardTemplateLang: e.target.value.trim() })} />}
              </Field>
            </div>
          </div>
        </Card>

        <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-paper/95 px-4 py-4 backdrop-blur-sm sm:-mx-6 sm:px-6">
          <Button type="submit" size="lg" loading={saving} disabled={!dirty && settings.source === "database"}>
            Save settings
          </Button>
          {unsaved ? <span className="text-sm text-stone">Unsaved changes</span> : null}
          {error ? <Notice tone="error" className="w-full">{error}</Notice> : null}
        </div>
      </form>

      <Card
        title="Connection"
        action={
          <Button variant="secondary" loading={checking} onClick={() => void runCheck()} disabled={dirty}>
            <PlugZap className="size-4" aria-hidden />
            Check connection
          </Button>
        }
      >
        {dirty ? <p className="text-sm text-stone">Save your changes first; the check uses the saved settings.</p> : null}
        {!check && !dirty ? <p className="text-sm text-stone">Checks the token, the phone number and whether the templates are approved.</p> : null}
        {check ? (
          <div className="flex flex-col gap-3">
            {check.phone ? (
              <p className="flex items-center gap-2 text-[15px]">
                <CheckCircle2 className="size-4 text-approve" aria-hidden />
                {check.phone.verifiedName || "Phone number"} · <span className="num">{check.phone.displayNumber}</span>
                {check.phone.quality ? <span className="text-sm text-stone">quality {check.phone.quality.toLowerCase()}</span> : null}
              </p>
            ) : null}
            {check.templates?.map((t) => (
              <p key={`${t.name}-${t.language}`} className="flex items-center gap-2 text-[15px]">
                {t.status === "APPROVED" ? (
                  <CheckCircle2 className="size-4 text-approve" aria-hidden />
                ) : (
                  <XCircle className="size-4 text-decline" aria-hidden />
                )}
                {t.name} <span className="text-stone">({t.language})</span> · {t.status.toLowerCase()}
              </p>
            ))}
            {check.problems.map((p) => (
              <Notice key={p} tone={check.phone ? "warn" : "error"}>
                {p}
              </Notice>
            ))}
            {check.ok ? <Notice tone="success">Everything needed for sending is in place.</Notice> : null}
          </div>
        ) : null}
      </Card>

      <Card title="Send a test message">
        <form onSubmit={sendTest} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px_auto] sm:items-end">
            <Field label="Mobile number">
              {(id) => <Input id={id} className="num" inputMode="tel" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} required />}
            </Field>
            <Field label="Message">
              {(id) => (
                <select
                  id={id}
                  value={testKind}
                  onChange={(e) => setTestKind(e.target.value as "otp" | "reward")}
                  className="h-12 rounded-xl border border-line bg-card px-3 text-[15px]"
                >
                  <option value="otp">OTP template (code 123456)</option>
                  <option value="reward">Reward alert template</option>
                </select>
              )}
            </Field>
            <Button type="submit" size="lg" loading={testing} disabled={dirty}>
              <Send className="size-4" aria-hidden />
              Send test
            </Button>
          </div>
          {dirty ? <p className="text-sm text-stone">Save your changes first; the test uses the saved settings.</p> : null}
          {testResult ? <Notice tone={testResult.tone}>{testResult.text}</Notice> : null}
        </form>
      </Card>

      {usage ? (
        <Card
          title="Usage this month"
          action={<span className="text-sm text-stone">Since {new Date(usage.since).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>}
        >
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["OTP codes", total("OTP", ["SENT", "MOCK"])],
              ["Reward alerts", total("REWARD", ["SENT", "MOCK"])],
              ["Failed", (usage.totals.filter((t) => t.status === "FAILED").reduce((a, t) => a + t.count, 0))],
              ["Over shop limit", total("REWARD", ["LIMITED"])],
            ].map(([label, value]) => (
              <div key={label as string}>
                <dt className="text-sm text-stone">{label}</dt>
                <dd className="num mt-1 text-[22px] font-semibold leading-none">{fmt(value as number)}</dd>
              </div>
            ))}
          </dl>
          {usage.perShop.length ? (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-[15px]">
                <thead>
                  <tr className="border-b border-line text-sm text-stone">
                    <th scope="col" className="py-2 pr-4 font-medium">Shop</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">OTP</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Reward alerts</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Failed</th>
                    <th scope="col" className="py-2 text-right font-medium">Over limit</th>
                  </tr>
                </thead>
                <tbody>
                  {usage.perShop.map((s) => (
                    <tr key={s.shopId} className="border-b border-line last:border-0">
                      <td className="py-2 pr-4">{s.name}</td>
                      <td className="num py-2 pr-4 text-right">{fmt(s.otp)}</td>
                      <td className="num py-2 pr-4 text-right">{fmt(s.reward)}</td>
                      <td className="num py-2 pr-4 text-right">{fmt(s.failed)}</td>
                      <td className="num py-2 text-right">{fmt(s.limited)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-sm text-stone">No messages yet this month.</p>
          )}
          {settings.mockMode ? <p className="mt-3 text-sm text-stone">In mock mode, counts include messages that were only printed to the log.</p> : null}
          {usage.recentFailures.length ? (
            <div className="mt-6">
              <h3 className="text-sm font-medium">Recent failures</h3>
              <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
                {usage.recentFailures.map((f) => (
                  <li key={f.id} className="px-4 py-2.5 text-sm">
                    <p>
                      <span className="font-medium">{f.kind}</span>
                      {f.shop ? ` · ${f.shop}` : ""}
                      {f.phoneLast4 ? <span className="num text-stone"> · ••{f.phoneLast4}</span> : null}
                      <span className="text-stone"> · {new Date(f.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                    </p>
                    {f.error ? <p className="mt-0.5 text-decline">{f.error}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
