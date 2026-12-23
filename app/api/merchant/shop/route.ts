import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { toPublicShop } from "@/lib/serialize";
import { hexColor, mediaUrl, openingHoursSchema, socialLinksSchema } from "@/lib/validation";
import { SKIN_IDS, normalizeAllowedSkins } from "@/lib/skins";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    name: z.string().trim().min(2).max(80),
    nameGu: z.string().trim().max(80).nullable(),
    tagline: z.string().trim().max(120).nullable(),
    logoUrl: mediaUrl,
    address: z.string().trim().max(240).nullable(),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    openingHours: openingHoursSchema,
    socialLinks: socialLinksSchema,
    cooldownHours: z.number().int().min(0, "Cooldown cannot be negative").max(720),
    /** Staff must type the bill when giving a stamp with a PIN. */
    pinBillRequired: z.boolean(),
    /** One bill stamps one card (ONE) or every ready card (ALL). */
    stampsPerBill: z.enum(["ONE", "ALL"]),
    /** Who may stamp by mobile number. */
    phoneStampBy: z.enum(["OWNER", "OWNER_AND_STAFF"]),
    themeAccent: hexColor,
    customerSkin: z.enum(SKIN_IDS),
    showSocialProof: z.boolean(),
    stampEnabled: z.boolean(),
    scratchEnabled: z.boolean(),
    menuEnabled: z.boolean(),
    luckyDrawEnabled: z.boolean(),
    /** Days a won reward can be claimed; null: no limit. */
    winExpiryDays: z.number().int().min(1, "Use at least 1 day").max(365).nullable(),
  })
  .partial();

export const GET = handle(async () => {
  const user = await requireOwner();
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId } });
  return json({ shop: toPublicShop(shop) });
});

export const PATCH = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, schema);
  await assertCanEdit(user.shopId);

  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId } });
  if (body.customerSkin && !normalizeAllowedSkins(shop.allowedSkins).includes(body.customerSkin)) {
    throw new HttpError(403, "This card style is not unlocked for your shop", "SKIN_LOCKED");
  }
  if (body.scratchEnabled && !shop.scratchAllowed) throw new HttpError(403, "Scratch cards aren't in your plan", "MODULE_NOT_IN_PLAN");
  if (body.menuEnabled && !shop.menuAllowed) throw new HttpError(403, "The digital menu isn't in your plan", "MODULE_NOT_IN_PLAN");
  if (body.luckyDrawEnabled && !shop.luckyDrawAllowed) throw new HttpError(403, "Lucky draws aren't in your plan", "MODULE_NOT_IN_PLAN");

  const updated = await prisma.shop.update({
    where: { id: user.shopId },
    data: {
      name: body.name,
      nameGu: body.nameGu === undefined ? undefined : body.nameGu || null,
      tagline: body.tagline === undefined ? undefined : body.tagline || null,
      logoUrl: body.logoUrl === undefined ? undefined : body.logoUrl || null,
      address: body.address === undefined ? undefined : body.address || null,
      lat: body.lat,
      lng: body.lng,
      openingHours: body.openingHours,
      socialLinks: body.socialLinks,
      cooldownHours: body.cooldownHours,
      pinBillRequired: body.pinBillRequired,
      stampsPerBill: body.stampsPerBill,
      phoneStampBy: body.phoneStampBy,
      themeAccent: body.themeAccent,
      customerSkin: body.customerSkin,
      showSocialProof: body.showSocialProof,
      stampEnabled: body.stampEnabled,
      scratchEnabled: body.scratchEnabled,
      menuEnabled: body.menuEnabled,
      luckyDrawEnabled: body.luckyDrawEnabled,
      winExpiryDays: body.winExpiryDays,
    },
  });
  return json({ shop: toPublicShop(updated) });
});
