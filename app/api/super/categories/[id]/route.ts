import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/billing";
import { CATEGORY_ICONS, slugify } from "@/lib/categories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(40).optional(),
  nameGu: z.string().trim().max(40).nullish(),
  slug: z.string().trim().max(40).optional(),
  icon: z.string().refine((v) => v in CATEGORY_ICONS, "Unknown icon").nullish(),
  isActive: z.boolean().optional(),
  /** Move this category up or down one place. */
  move: z.enum(["up", "down"]).optional(),
  /** Move every shop in this category to another one. */
  moveShopsTo: z.string().min(1).optional(),
});

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const admin = await requireSuperAdmin();
  const { id } = await params;
  const body = await parseBody(req, patchSchema);
  const category = await prisma.businessCategory.findUnique({ where: { id } });
  if (!category) throw new HttpError(404, "Category not found", "NOT_FOUND");

  if (body.move) {
    const all = await prisma.businessCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
    const i = all.findIndex((c) => c.id === id);
    const j = body.move === "up" ? i - 1 : i + 1;
    if (j >= 0 && j < all.length) {
      [all[i], all[j]] = [all[j]!, all[i]!];
      await prisma.$transaction(all.map((c, n) => prisma.businessCategory.update({ where: { id: c.id }, data: { sortOrder: n } })));
    }
    return json({ ok: true });
  }

  if (body.moveShopsTo) {
    if (body.moveShopsTo === id) throw new HttpError(400, "Choose a different category", "VALIDATION");
    const target = await prisma.businessCategory.findUnique({ where: { id: body.moveShopsTo } });
    if (!target) throw new HttpError(404, "Category not found", "NOT_FOUND");
    const moved = await prisma.shop.updateMany({ where: { categoryId: id }, data: { categoryId: target.id } });
    await logAction(admin, "category.move", `Moved ${moved.count} shop${moved.count === 1 ? "" : "s"} from ${category.name} to ${target.name}`);
    return json({ moved: moved.count });
  }

  const data: Prisma.BusinessCategoryUpdateInput = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.nameGu !== undefined) data.nameGu = body.nameGu || null;
  if (body.slug !== undefined) {
    const slug = slugify(body.slug);
    if (slug.length < 2) throw new HttpError(400, "Use letters or numbers in the link name", "VALIDATION");
    data.slug = slug;
  }
  if (body.icon !== undefined) data.icon = body.icon ?? null;
  if (body.isActive !== undefined) data.isActive = body.isActive;
  try {
    const updated = await prisma.businessCategory.update({ where: { id }, data });
    const what =
      body.isActive === false ? `Turned off category ${updated.name}` : body.isActive === true ? `Turned on category ${updated.name}` : `Edited category ${updated.name}`;
    await logAction(admin, "category.update", what);
    return json({ ok: true });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new HttpError(409, "A category with this name or link already exists", "TAKEN");
    }
    throw err;
  }
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const admin = await requireSuperAdmin();
  const { id } = await params;
  const category = await prisma.businessCategory.findUnique({ where: { id }, include: { _count: { select: { shops: true } } } });
  if (!category) throw new HttpError(404, "Category not found", "NOT_FOUND");
  if (category._count.shops > 0) {
    throw new HttpError(
      409,
      `${category._count.shops} shop${category._count.shops === 1 ? " is" : "s are"} in this category. Move them to another category or turn it off instead.`,
      "IN_USE",
    );
  }
  await prisma.businessCategory.delete({ where: { id } });
  await logAction(admin, "category.delete", `Deleted category ${category.name}`);
  return json({ ok: true });
});
