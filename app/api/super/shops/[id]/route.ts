import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { slugSchema } from "@/lib/validation";

export const runtime = "nodejs";

const schema = z
  .object({
    name: z.string().trim().min(2, "Shop name is too short").max(80),
    nameGu: z.string().trim().max(80).nullable(),
    slug: slugSchema,
    isActive: z.boolean(),
    waRewardAlertsAllowed: z.boolean(),
    waMonthlyLimit: z.number().int().min(0, "Limit cannot be negative").max(1_000_000).nullable(),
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
  await prisma.shop.update({
    where: { id },
    data: {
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
