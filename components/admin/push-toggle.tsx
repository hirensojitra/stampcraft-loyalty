"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { api } from "@/lib/api-client";
import { useI18n } from "../i18n-provider";
import { cx, useToast } from "../ui";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type State = "unsupported" | "unconfigured" | "blocked" | "off" | "on" | "working";

export function PushToggle({ publicKey }: { publicKey: string | null }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [state, setState] = useState<State>("working");
  const gu = lang === "gu" ? "font-gu" : "";

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState("unsupported");
        return;
      }
      if (!publicKey) {
        setState("unconfigured");
        return;
      }
      if (Notification.permission === "denied") {
        setState("blocked");
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("off"));
  }, [publicKey]);

  async function enable() {
    if (!publicKey) return;
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
      const json = sub.toJSON();
      await api("/api/merchant/push", { body: { endpoint: json.endpoint, keys: json.keys } });
      setState("on");
    } catch {
      toast(t("err.generic"), "error");
      setState("off");
    }
  }

  async function disable() {
    setState("working");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await api("/api/merchant/push", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => undefined);
        await sub.unsubscribe();
      }
    } finally {
      setState("off");
    }
  }

  if (state === "unsupported") return null;

  const label =
    state === "on"
      ? t("queue.alertsOn")
      : state === "blocked"
        ? t("queue.alertsBlocked")
        : state === "unconfigured"
          ? t("queue.alertsUnavailable")
          : t("queue.alertsOff");

  return (
    <button
      type="button"
      onClick={() => void (state === "on" ? disable() : enable())}
      disabled={state === "working" || state === "blocked" || state === "unconfigured"}
      aria-pressed={state === "on"}
      className={cx(
        "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed",
        state === "on" ? "border-approve/30 bg-approve-soft text-approve" : "border-line bg-card text-ink hover:border-line-strong",
        (state === "blocked" || state === "unconfigured") && "text-muted",
      )}
    >
      {state === "on" ? <Bell className="size-4" aria-hidden /> : <BellOff className="size-4" aria-hidden />}
      <span className={gu}>{label}</span>
    </button>
  );
}
