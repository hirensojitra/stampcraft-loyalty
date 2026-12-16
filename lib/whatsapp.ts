import "server-only";
import type { WaMessageKind, WaMessageStatus } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import { unseal } from "./secret-box";
import { startOfMonthInTz } from "./time";

export type Lang = "en" | "gu";

// ─── Configuration ───────────────────────────────────────────────────────
// Super admin saves settings in the WhatsAppSettings row. Until that row exists,
// the WA_* environment variables apply, so existing deployments keep working.

export interface WaConfig {
  source: "database" | "environment";
  mockMode: boolean;
  graphVersion: string;
  phoneNumberId: string | null;
  businessAccountId: string | null;
  accessToken: string | null;
  accessTokenLast4: string | null;
  /** A token is stored but can't be decrypted (the encryption key changed). */
  tokenUnreadable: boolean;
  otpTemplateName: string;
  otpLangEn: string;
  otpLangGu: string;
  /** Separate Gujarati template; empty means otpTemplateName in Gujarati. */
  otpTemplateNameGu: string;
  rewardAlertsEnabled: boolean;
  rewardTemplateName: string;
  rewardTemplateLang: string;
  updatedAt: string | null;
}

const CACHE_MS = 15_000;
let cache: { at: number; config: WaConfig } | null = null;

export function invalidateWaConfig() {
  cache = null;
}

function fromEnv(): WaConfig {
  const token = process.env.WA_ACCESS_TOKEN || null;
  return {
    source: "environment",
    mockMode: process.env.WHATSAPP_MOCK_MODE === "true",
    graphVersion: process.env.WA_GRAPH_VERSION || "v21.0",
    phoneNumberId: process.env.WA_PHONE_NUMBER_ID || null,
    businessAccountId: process.env.WA_BUSINESS_ACCOUNT_ID || null,
    accessToken: token,
    accessTokenLast4: token ? token.slice(-4) : null,
    tokenUnreadable: false,
    otpTemplateName: process.env.WA_OTP_TEMPLATE_NAME || "stampcraft_otp",
    otpLangEn: process.env.WA_OTP_LANG_EN || "en",
    otpLangGu: process.env.WA_OTP_LANG_GU || "gu",
    otpTemplateNameGu: process.env.WA_OTP_TEMPLATE_NAME_GU || "",
    rewardAlertsEnabled: process.env.WA_SEND_REWARD_ALERTS === "true",
    rewardTemplateName: process.env.WA_REWARD_TEMPLATE_NAME || "stampcraft_reward_unlocked",
    rewardTemplateLang: process.env.WA_REWARD_TEMPLATE_LANG || "en",
    updatedAt: null,
  };
}

export async function getWaConfig(): Promise<WaConfig> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.config;
  const row = await prisma.whatsAppSettings.findUnique({ where: { id: "default" } });
  let config: WaConfig;
  if (!row) {
    config = fromEnv();
  } else {
    const token = row.accessTokenEnc ? unseal(row.accessTokenEnc) : null;
    config = {
      source: "database",
      mockMode: row.mockMode,
      graphVersion: row.graphVersion,
      phoneNumberId: row.phoneNumberId,
      businessAccountId: row.businessAccountId,
      accessToken: token,
      accessTokenLast4: row.accessTokenLast4,
      tokenUnreadable: Boolean(row.accessTokenEnc) && !token,
      otpTemplateName: row.otpTemplateName,
      otpLangEn: row.otpLangEn,
      otpLangGu: row.otpLangGu,
      otpTemplateNameGu: row.otpTemplateNameGu,
      rewardAlertsEnabled: row.rewardAlertsEnabled,
      rewardTemplateName: row.rewardTemplateName,
      rewardTemplateLang: row.rewardTemplateLang,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
  cache = { at: Date.now(), config };
  return config;
}

/** True when the customer UI may show the small "OTP is mocked" banner. */
export async function showDevMockBanner(): Promise<boolean> {
  return process.env.NODE_ENV === "development" && (await getWaConfig()).mockMode;
}

// ─── Usage log ───────────────────────────────────────────────────────────

async function logMessage(entry: {
  shopId?: string | null;
  kind: WaMessageKind;
  status: WaMessageStatus;
  phone?: string;
  error?: string;
}) {
  await prisma.whatsAppMessage
    .create({
      data: {
        shopId: entry.shopId ?? null,
        kind: entry.kind,
        status: entry.status,
        phoneLast4: entry.phone ? entry.phone.slice(-4) : null,
        error: entry.error ? entry.error.slice(0, 300) : null,
      },
    })
    .catch((err) => console.error("[whatsapp] could not log message", err));
}

/** Reward alerts sent (or mocked) for a shop since the 1st of this month. */
export async function rewardAlertsThisMonth(shopId: string): Promise<number> {
  return prisma.whatsAppMessage.count({
    where: { shopId, kind: "REWARD", status: { in: ["SENT", "MOCK"] }, createdAt: { gte: startOfMonthInTz() } },
  });
}

// ─── Meta Graph API ──────────────────────────────────────────────────────

/** A Meta API failure with Meta's own explanation, for super admin. */
export class WaSendError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function graphError(res: Response): Promise<WaSendError> {
  const text = await res.text().catch(() => "");
  let message = `Meta API returned HTTP ${res.status}`;
  try {
    const err = (JSON.parse(text) as { error?: { message?: string; code?: number; error_data?: { details?: string } } }).error;
    if (err?.message) {
      message = `${err.error_data?.details || err.message}${err.code ? ` (code ${err.code})` : ""}`;
    }
  } catch {
    // Not JSON: keep the HTTP status message.
  }
  return new WaSendError(res.status, message);
}

function requireCredentials(config: WaConfig): { phoneNumberId: string; accessToken: string } {
  if (config.tokenUnreadable) {
    throw new WaSendError(0, "The saved access token can't be decrypted. Enter it again in super admin.");
  }
  if (!config.phoneNumberId || !config.accessToken) {
    throw new WaSendError(0, "WhatsApp is not configured: phone number ID or access token is missing.");
  }
  return { phoneNumberId: config.phoneNumberId, accessToken: config.accessToken };
}

async function postToMeta(config: WaConfig, body: unknown): Promise<void> {
  const { phoneNumberId, accessToken } = requireCredentials(config);
  const res = await fetch(`https://graph.facebook.com/${config.graphVersion}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw await graphError(res);
}

async function getFromMeta<T>(config: WaConfig, path: string): Promise<T> {
  const { accessToken } = requireCredentials(config);
  const res = await fetch(`https://graph.facebook.com/${config.graphVersion}/${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw await graphError(res);
  return (await res.json()) as T;
}

/**
 * Authentication templates take the code as the body parameter AND as the
 * "copy code" URL button parameter (index 0).
 */
/** The sign-in template and language for a customer's language. */
export function otpTemplateFor(config: WaConfig, lang: Lang): { name: string; language: string } {
  if (lang === "gu") return { name: config.otpTemplateNameGu || config.otpTemplateName, language: config.otpLangGu };
  return { name: config.otpTemplateName, language: config.otpLangEn };
}

function otpMessage(config: WaConfig, phone: string, otp: string, lang: Lang) {
  const tpl = otpTemplateFor(config, lang);
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: `91${phone}`,
    type: "template",
    template: {
      name: tpl.name,
      language: { code: tpl.language },
      components: [
        { type: "body", parameters: [{ type: "text", text: otp }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otp }] },
      ],
    },
  };
}

function rewardMessage(config: WaConfig, p: { phone: string; customerName: string; rewardTitle: string; shopName: string }) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: `91${p.phone}`,
    type: "template",
    template: {
      name: config.rewardTemplateName,
      language: { code: config.rewardTemplateLang },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: p.customerName || "Customer" },
            { type: "text", text: p.rewardTitle },
            { type: "text", text: p.shopName },
          ],
        },
      ],
    },
  };
}

/** Last four digits only, so logs don't hold customers' full numbers. */
const maskPhone = (phone: string) => `+91 ••••••${phone.slice(-4)}`;

/**
 * Sign-in codes are never written to the logs unless this is a development server or
 * LOG_OTP_CODES=true is set (for local testing only, never on the live server).
 */
const logCodes = () => process.env.NODE_ENV === "development" || process.env.LOG_OTP_CODES === "true";

function printMock(lines: string[]) {
  console.info(
    `\n┌──────────────── WHATSAPP MOCK ────────────────\n` +
      lines.map((l) => `│ ${l}\n`).join("") +
      `└───────────────────────────────────────────────\n`,
  );
}

// ─── Senders ─────────────────────────────────────────────────────────────

/** Sends the customer OTP. Throws an HttpError the customer can see when sending fails. */
export async function sendOtpMessage(phone: string, otp: string, lang: Lang, shopId?: string): Promise<void> {
  const config = await getWaConfig();
  if (config.mockMode) {
    printMock([logCodes() ? `OTP for +91 ${phone}: ${otp}   (lang: ${lang})` : `OTP for ${maskPhone(phone)}: code not logged   (lang: ${lang})`]);
    await logMessage({ shopId, kind: "OTP", status: "MOCK", phone });
    return;
  }
  try {
    await postToMeta(config, otpMessage(config, phone, otp, lang));
    await logMessage({ shopId, kind: "OTP", status: "SENT", phone });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[whatsapp] OTP send failed: ${message}`);
    await logMessage({ shopId, kind: "OTP", status: "FAILED", phone, error: message });
    throw new HttpError(502, "Could not send the WhatsApp message", "SEND_FAILED");
  }
}

/**
 * Tells a customer that a milestone reward unlocked. Runs only when super admin
 * has turned reward alerts on, the shop is allowed and the owner has them on,
 * and the shop is under its monthly limit. Never throws — alerts are best effort.
 */
export async function sendRewardAlert(params: {
  shopId: string;
  phone: string;
  customerName: string;
  rewardTitle: string;
  shopName: string;
}): Promise<void> {
  try {
    const config = await getWaConfig();
    if (!config.rewardAlertsEnabled) return;
    const shop = await prisma.shop.findUnique({
      where: { id: params.shopId },
      select: { waRewardAlertsAllowed: true, waRewardAlertsEnabled: true, waMonthlyLimit: true },
    });
    if (!shop?.waRewardAlertsAllowed || !shop.waRewardAlertsEnabled) return;
    if (shop.waMonthlyLimit != null && (await rewardAlertsThisMonth(params.shopId)) >= shop.waMonthlyLimit) {
      await logMessage({ shopId: params.shopId, kind: "REWARD", status: "LIMITED", phone: params.phone });
      return;
    }
    if (config.mockMode) {
      console.info(`[whatsapp mock] reward alert → ${maskPhone(params.phone)}: "${params.rewardTitle}" at ${params.shopName}`);
      await logMessage({ shopId: params.shopId, kind: "REWARD", status: "MOCK", phone: params.phone });
      return;
    }
    try {
      await postToMeta(config, rewardMessage(config, params));
      await logMessage({ shopId: params.shopId, kind: "REWARD", status: "SENT", phone: params.phone });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await logMessage({ shopId: params.shopId, kind: "REWARD", status: "FAILED", phone: params.phone, error: message });
      throw err;
    }
  } catch (err) {
    console.error("[whatsapp] reward alert failed", err instanceof Error ? err.message : err);
  }
}

/** Super admin "send test message". Throws WaSendError with Meta's explanation on failure. */
export async function sendTestMessage(phone: string, kind: "otp" | "reward"): Promise<"SENT" | "MOCK"> {
  const config = await getWaConfig();
  const label = kind === "otp" ? "test OTP 123456" : "test reward alert";
  if (config.mockMode) {
    printMock([`TEST (${label}) for +91 ${phone}`]);
    await logMessage({ kind: "TEST", status: "MOCK", phone });
    return "MOCK";
  }
  try {
    await postToMeta(
      config,
      kind === "otp"
        ? otpMessage(config, phone, "123456", "en")
        : rewardMessage(config, { phone, customerName: "Test customer", rewardTitle: "Test reward", shopName: "StampCraft" }),
    );
    await logMessage({ kind: "TEST", status: "SENT", phone });
    return "SENT";
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logMessage({ kind: "TEST", status: "FAILED", phone, error: message });
    throw err instanceof WaSendError ? err : new WaSendError(0, message);
  }
}

export interface WaCheckResult {
  ok: boolean;
  phone: { displayNumber: string; verifiedName: string; quality: string | null } | null;
  templates: { name: string; language: string; status: string }[] | null;
  problems: string[];
}

/** Super admin "check connection": token, phone number and (with a business account ID) template approval. */
export async function checkWhatsApp(): Promise<WaCheckResult> {
  const config = await getWaConfig();
  const result: WaCheckResult = { ok: false, phone: null, templates: null, problems: [] };
  try {
    const phone = await getFromMeta<{ display_phone_number?: string; verified_name?: string; quality_rating?: string }>(
      config,
      `${config.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
    );
    result.phone = {
      displayNumber: phone.display_phone_number ?? "",
      verifiedName: phone.verified_name ?? "",
      quality: phone.quality_rating ?? null,
    };
  } catch (err) {
    result.problems.push(err instanceof Error ? err.message : String(err));
    return result;
  }

  if (!config.businessAccountId) {
    result.problems.push("Add the WhatsApp Business Account ID to check that the templates are approved.");
  } else {
    try {
      const list = await getFromMeta<{ data: { name: string; language: string; status: string }[] }>(
        config,
        `${config.businessAccountId}/message_templates?fields=name,language,status&limit=200`,
      );
      const wanted = [
        otpTemplateFor(config, "en"),
        otpTemplateFor(config, "gu"),
        ...(config.rewardAlertsEnabled ? [{ name: config.rewardTemplateName, language: config.rewardTemplateLang }] : []),
      ];
      result.templates = wanted.map((w) => {
        const found = list.data.find((t) => t.name === w.name && t.language === w.language);
        return { name: w.name, language: w.language, status: found?.status ?? "MISSING" };
      });
      for (const t of result.templates) {
        if (t.status !== "APPROVED") result.problems.push(`Template ${t.name} (${t.language}) is ${t.status.toLowerCase()}.`);
      }
    } catch (err) {
      result.problems.push(err instanceof Error ? err.message : String(err));
    }
  }
  result.ok = result.problems.length === 0;
  return result;
}
