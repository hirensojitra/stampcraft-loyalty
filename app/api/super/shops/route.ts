import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { generatePassword } from "@/lib/passwords";
import { logAction, planFeatures } from "@/lib/billing";
import { endOfIndiaDay } from "@/lib/billing-shared";
import { superShopRows } from "@/lib/super-data";
import { nameSchema, passwordSchema, phoneSchema, slugSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireSuperAdmin();
  return json({ shops: await superShopRows() });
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
  categoryId: z.string({ required_error: "Choose a business category" }).min(1, "Choose a business category").max(40),
  planId: z.string().min(1).max(40).nullable().optional(),
  /** Free days before the first payment is due. 0 or missing: no trial. */
  trialDays: z.number().int().min(0).max(120).optional(),
  /** The enquiry this shop came from, marked as won. */
  leadId: z.string().min(1).max(40).optional(),
});

export const POST = handle(async (req: Request) => {
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, createSchema);
  const plan = body.planId ? await prisma.plan.findUnique({ where: { id: body.planId } }) : null;
  if (body.planId && !plan) throw new HttpError(404, "Plan not found", "NOT_FOUND");
  const category = await prisma.businessCategory.findUnique({ where: { id: body.categoryId } });
  if (!category || !category.isActive) throw new HttpError(400, "Choose a business category", "VALIDATION");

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
      trialEndsAt: body.trialDays ? endOfIndiaDay(body.trialDays) : null,
      name: body.name,
      nameGu: body.nameGu || null,
      slug: body.slug,
      tagline: body.tagline || null,
      categoryId: category.id,
      users: {
        create: { name: body.ownerName, phone: body.ownerPhone, passwordHash, role: "SHOP_OWNER" },
      },
    },
  });
  if (plan) await prisma.shop.update({ where: { id: shop.id }, data: planFeatures(plan, shop.customerSkin) });
  if (body.leadId) {
    await prisma.lead.updateMany({ where: { id: body.leadId }, data: { status: "WON", shopId: shop.id } });
  }
  await logAction(
    admin,
    "shop.create",
    `Created ${shop.name}${plan ? ` on ${plan.name}` : ""}${body.trialDays ? ` with a ${body.trialDays}-day trial` : ""}`,
    shop.id,
  );
  return json({ id: shop.id, slug: shop.slug, ownerPassword: generated }, { status: 201 });
});
