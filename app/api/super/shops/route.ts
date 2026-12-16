import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { generatePassword } from "@/lib/passwords";
import { startOfMonthInTz } from "@/lib/time";
import { effectiveSkin, normalizeAllowedSkins } from "@/lib/skins";
import { nameSchema, passwordSchema, phoneSchema, slugSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireSuperAdmin();
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);

  const shops = await prisma.shop.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      users: { where: { role: "SHOP_OWNER" }, select: { name: true, phone: true }, take: 1 },
      _count: { select: { customers: true, offers: true } },
    },
  });

  const [stamps30d, redeems, waMonth] = await Promise.all([
    prisma.stampRequest.groupBy({
      by: ["shopId"],
      where: { type: "STAMP", status: "APPROVED", createdAt: { gte: since } },
      _count: { _all: true },
    }),
    prisma.stampRequest.groupBy({
      by: ["shopId"],
      where: { type: "REDEEM", status: "APPROVED" },
      _count: { _all: true },
    }),
    prisma.whatsAppMessage.groupBy({
      by: ["shopId", "kind"],
      where: { createdAt: { gte: startOfMonthInTz() }, status: { in: ["SENT", "MOCK"] }, shopId: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const waCount = (shopId: string, kind: "OTP" | "REWARD") =>
    waMonth.find((r) => r.shopId === shopId && r.kind === kind)?._count._all ?? 0;
  const stampMap = new Map(stamps30d.map((s) => [s.shopId, s._count._all]));
  const redeemMap = new Map(redeems.map((s) => [s.shopId, s._count._all]));

  return json({
    shops: shops.map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      nameGu: s.nameGu,
      isActive: s.isActive,
      allowedSkins: normalizeAllowedSkins(s.allowedSkins),
      customerSkin: effectiveSkin(s.customerSkin, s.allowedSkins),
      createdAt: s.createdAt.toISOString(),
      owner: s.users[0] ?? null,
      customers: s._count.customers,
      offers: s._count.offers,
      stamps30d: stampMap.get(s.id) ?? 0,
      rewardsRedeemed: redeemMap.get(s.id) ?? 0,
      whatsapp: {
        rewardAlertsAllowed: s.waRewardAlertsAllowed,
        rewardAlertsEnabled: s.waRewardAlertsEnabled,
        monthlyLimit: s.waMonthlyLimit,
        otpThisMonth: waCount(s.id, "OTP"),
        rewardThisMonth: waCount(s.id, "REWARD"),
      },
    })),
  });
});

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  nameGu: z.string().trim().max(80).optional().default(""),
  slug: slugSchema,
  tagline: z.string().trim().max(120).optional().default(""),
  ownerName: nameSchema,
  ownerPhone: phoneSchema,
  /** Empty or missing: a temporary password is generated and returned once. */
  ownerPassword: z.union([passwordSchema, z.literal("")]).optional(),
});

export const POST = handle(async (req: Request) => {
  await requireSuperAdmin();
  const body = await parseBody(req, createSchema);

  const [slugTaken, phoneTaken] = await Promise.all([
    prisma.shop.findUnique({ where: { slug: body.slug } }),
    prisma.user.findUnique({ where: { phone: body.ownerPhone } }),
  ]);
  if (slugTaken) throw new HttpError(409, "That shop link is already taken", "EXISTS");
  if (phoneTaken) throw new HttpError(409, "That owner phone already has an account", "EXISTS");

  const generated = body.ownerPassword ? null : generatePassword();
  const passwordHash = await bcrypt.hash(body.ownerPassword || generated!, 12);
  const shop = await prisma.shop.create({
    data: {
      name: body.name,
      nameGu: body.nameGu || null,
      slug: body.slug,
      tagline: body.tagline || null,
      users: {
        create: { name: body.ownerName, phone: body.ownerPhone, passwordHash, role: "SHOP_OWNER" },
      },
    },
  });
  return json({ id: shop.id, slug: shop.slug, ownerPassword: generated }, { status: 201 });
});
