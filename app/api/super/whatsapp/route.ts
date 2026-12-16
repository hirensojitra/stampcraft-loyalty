import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAction } from "@/lib/billing";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { seal } from "@/lib/secret-box";
import { getWaConfig, invalidateWaConfig } from "@/lib/whatsapp";
import { whatsappSettingsView, whatsappUsage } from "@/lib/whatsapp-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const metaId = z
  .string()
  .trim()
  .regex(/^\d{5,30}$|^$/, "Use the numeric ID from Meta");
const templateName = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{1,512}$/, "Template names use lowercase letters, numbers and underscores");
const langCode = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, "Use a language code such as en, gu or en_US");

const schema = z.object({
  mockMode: z.boolean(),
  graphVersion: z
    .string()
    .trim()
    .regex(/^v\d{1,3}\.\d$/, "Use a Graph API version such as v21.0"),
  phoneNumberId: metaId,
  businessAccountId: metaId,
  /** Omit to keep the saved token. */
  accessToken: z.string().trim().min(20, "That access token looks too short").max(1000).optional(),
  clearAccessToken: z.boolean().optional(),
  otpTemplateName: templateName,
  otpLangEn: langCode,
  otpLangGu: langCode,
  /** Empty: use otpTemplateName for Gujarati too. */
  otpTemplateNameGu: z.union([templateName, z.literal("")]).optional().default(""),
  rewardAlertsEnabled: z.boolean(),
  rewardTemplateName: templateName,
  rewardTemplateLang: langCode,
});

export const GET = handle(async () => {
  await requireSuperAdmin();
  const [settings, usage] = await Promise.all([whatsappSettingsView(), whatsappUsage()]);
  return json({ settings, usage });
});

export const PUT = handle(async (req: Request) => {
  const user = await requireSuperAdmin();
  const body = await parseBody(req, schema);
  const current = await getWaConfig();

  // Token: a new one replaces; "clear" removes; otherwise keep the saved one.
  // On the first save, a token from .env carries over so nothing has to be re-entered.
  let tokenData: { accessTokenEnc: string | null; accessTokenLast4: string | null } | undefined;
  if (body.accessToken) {
    tokenData = { accessTokenEnc: seal(body.accessToken), accessTokenLast4: body.accessToken.slice(-4) };
  } else if (body.clearAccessToken) {
    tokenData = { accessTokenEnc: null, accessTokenLast4: null };
  } else if (current.source === "environment" && current.accessToken) {
    tokenData = { accessTokenEnc: seal(current.accessToken), accessTokenLast4: current.accessToken.slice(-4) };
  }

  const willHaveToken = tokenData ? Boolean(tokenData.accessTokenEnc) : Boolean(current.accessToken);
  if (!body.mockMode && (!body.phoneNumberId || !willHaveToken)) {
    throw new HttpError(400, "Add the phone number ID and access token before turning on live sending", "VALIDATION");
  }
  if (!body.mockMode && !tokenData && current.tokenUnreadable) {
    throw new HttpError(400, "The saved access token can't be decrypted. Enter it again.", "VALIDATION");
  }

  const data = {
    mockMode: body.mockMode,
    graphVersion: body.graphVersion,
    phoneNumberId: body.phoneNumberId || null,
    businessAccountId: body.businessAccountId || null,
    otpTemplateName: body.otpTemplateName,
    otpLangEn: body.otpLangEn,
    otpLangGu: body.otpLangGu,
    otpTemplateNameGu: body.otpTemplateNameGu,
    rewardAlertsEnabled: body.rewardAlertsEnabled,
    rewardTemplateName: body.rewardTemplateName,
    rewardTemplateLang: body.rewardTemplateLang,
    updatedById: user.userId,
    ...tokenData,
  };
  await prisma.whatsAppSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
  invalidateWaConfig();
  await logAction(
    user,
    "whatsapp.settings",
    `Saved WhatsApp settings (${body.mockMode ? "test mode" : "live sending"}${tokenData?.accessTokenEnc && body.accessToken ? ", new access token" : ""})`,
  );
  return json({ settings: await whatsappSettingsView() });
});
