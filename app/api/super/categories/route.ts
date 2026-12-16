import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/billing";
import { CATEGORY_ICONS, slugify } from "@/lib/categories";
import { listCategories } from "@/lib/categories-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(40),
  nameGu: z.string().trim().max(40).nullish(),
  slug: z.string().trim().max(40).nullish(),
  icon: z.string().refine((v) => v in CATEGORY_ICONS, "Unknown icon").nullish(),
});

export const GET = handle(async () => {
  await requireSuperAdmin();
  return json({ categories: await listCategories() });
});

export const POST = handle(async (req: Request) => {
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, createSchema);
  const slug = slugify(body.slug || body.name);
  if (slug.length < 2) throw new HttpError(400, "Use letters or numbers in the link name", "VALIDATION");
  const last = await prisma.businessCategory.aggregate({ _max: { sortOrder: true } });
  try {
    const created = await prisma.businessCategory.create({
      data: {
        name: body.name,
        nameGu: body.nameGu || null,
        slug,
        icon: body.icon ?? null,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
    await logAction(admin, "category.create", `Added business category ${created.name}`);
    return json({ id: created.id }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new HttpError(409, "A category with this name or link already exists", "TAKEN");
    }
    throw err;
  }
});
