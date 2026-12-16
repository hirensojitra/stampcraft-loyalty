import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { slugSchema } from "@/lib/validation";
import { DEFAULT_SKIN, SKIN_IDS, normalizeAllowedSkins } from "@/lib/skins";

export const runtime = "nodejs";

const schema = z
  .object({
    name: z.string().trim().min(2, "Shop name is too short").max(80),
    nameGu: z.string().trim().max(80).nullable(),
    slug: slugSchema,
    isActive: z.boolean(),
    waRewardAlertsAllowed: z.boolean(),
    waMonthlyLimit: z.number().int().min(0, "Limit cannot be negative").max(1_000_000).nullable(),
    /** Card styles the owner may choose from. Classic is always added. */
    allowedSkins: z.array(z.enum(SKIN_IDS)).max(SKIN_IDS.length),
  })
  .partial();

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  await requireSuperAdmin();
  const body = await parseBody(req, schema);
  const shop = await prisma.shop.findUnique({ where: { id } });
  if (!shop) throw new HttpError(404, "Shop not found", "NOT_FOUND");
  if (body.slug && body.slug !== shop.slug) {
    if (await prisma.shop.findUnique({ where: { slug: body.slug }, select: { id: true } })) {
      throw new HttpError(409, "That shop link is already taken", "EXISTS");
    }
  }
  const allowedSkins = body.allowedSkins ? normalizeAllowedSkins(body.allowedSkins) : undefined;
  // Taking away the style a shop is using puts its customers back on Classic.
  const customerSkin = allowedSkins && !allowedSkins.includes(shop.customerSkin as never) ? DEFAULT_SKIN : undefined;
  await prisma.shop.update({
    where: { id },
    data: {
      allowedSkins,
      customerSkin,
      name: body.name,
      nameGu: body.nameGu === undefined ? undefined : body.nameGu || null,
      slug: body.slug,
      isActive: body.isActive,
      waRewardAlertsAllowed: body.waRewardAlertsAllowed,
      waMonthlyLimit: body.waMonthlyLimit,
    },
  });
  return json({ ok: true });
});
