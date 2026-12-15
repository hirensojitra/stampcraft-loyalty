import "server-only";
import { HttpError } from "./http";

export type Lang = "en" | "gu";

export function isWhatsAppMock(): boolean {
  return process.env.WHATSAPP_MOCK_MODE === "true";
}

/** True when the customer UI may show the small "OTP is mocked" banner. */
export function showDevMockBanner(): boolean {
  return isWhatsAppMock() && process.env.NODE_ENV === "development";
}

function graphUrl(): string {
  const version = process.env.WA_GRAPH_VERSION || "v21.0";
  const id = process.env.WA_PHONE_NUMBER_ID;
  if (!id) throw new HttpError(500, "WhatsApp is not configured", "SEND_FAILED");
  return `https://graph.facebook.com/${version}/${id}/messages`;
}

async function postToMeta(body: unknown): Promise<void> {
  const token = process.env.WA_ACCESS_TOKEN;
  if (!token) throw new HttpError(500, "WhatsApp is not configured", "SEND_FAILED");
  const res = await fetch(graphUrl(), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error(`[whatsapp] Meta API ${res.status}: ${detail}`);
    throw new HttpError(502, "Could not send the WhatsApp message", "SEND_FAILED");
  }
}

/**
 * Sends the OTP using a Meta AUTHENTICATION template.
 * Authentication templates take the code as the body parameter AND as the
 * "copy code" URL button parameter (index 0).
 */
export async function sendOtpMessage(phone: string, otp: string, lang: Lang): Promise<void> {
  if (isWhatsAppMock()) {
    console.info(
      `\n┌──────────────── WHATSAPP MOCK ────────────────\n` +
        `│ OTP for +91 ${phone}: ${otp}   (lang: ${lang})\n` +
        `└───────────────────────────────────────────────\n`,
    );
    return;
  }

  const template = process.env.WA_OTP_TEMPLATE_NAME;
  if (!template) throw new HttpError(500, "WhatsApp OTP template is not configured", "SEND_FAILED");
  const languageCode = lang === "gu" ? process.env.WA_OTP_LANG_GU || "gu" : process.env.WA_OTP_LANG_EN || "en";

  await postToMeta({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: `91${phone}`,
    type: "template",
    template: {
      name: template,
      language: { code: languageCode },
      components: [
        { type: "body", parameters: [{ type: "text", text: otp }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otp }] },
      ],
    },
  });
}

/**
 * Optional hook: notifies a customer that a milestone reward unlocked.
 * Disabled unless WA_SEND_REWARD_ALERTS=true. Never throws — alerts are best effort.
 */
export async function sendRewardAlert(params: {
  phone: string;
  customerName: string;
  rewardTitle: string;
  shopName: string;
}): Promise<void> {
  if (process.env.WA_SEND_REWARD_ALERTS !== "true") return;
  try {
    if (isWhatsAppMock()) {
      console.info(`[whatsapp mock] reward alert → +91 ${params.phone}: "${params.rewardTitle}" at ${params.shopName}`);
      return;
    }
    const template = process.env.WA_REWARD_TEMPLATE_NAME;
    if (!template) return;
    await postToMeta({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: `91${params.phone}`,
      type: "template",
      template: {
        name: template,
        language: { code: process.env.WA_REWARD_TEMPLATE_LANG || "en" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: params.customerName || "Customer" },
              { type: "text", text: params.rewardTitle },
              { type: "text", text: params.shopName },
            ],
          },
        ],
      },
    });
  } catch (err) {
    console.error("[whatsapp] reward alert failed", err);
  }
}
