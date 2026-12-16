import "server-only";
import { prisma } from "./db";
import { STARTER_CATEGORIES } from "./categories";

/** Adds the starter categories the first time they are needed. */
export async function ensureStarterCategories(): Promise<void> {
  const settings = await prisma.platformSettings.upsert({ where: { id: "default" }, create: {}, update: {} });
  if (settings.categoriesSeeded) return;
  const claimed = await prisma.platformSettings.updateMany({
    where: { id: "default", categoriesSeeded: false },
    data: { categoriesSeeded: true },
  });
  if (claimed.count === 0) return;
  const count = await prisma.businessCategory.count();
  if (count > 0) return;
  await prisma.businessCategory.createMany({
    data: STARTER_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i })),
    skipDuplicates: true,
  });
}

export async function listCategories(opts: { activeOnly?: boolean } = {}) {
  await ensureStarterCategories();
  const rows = await prisma.businessCategory.findMany({
    where: opts.activeOnly ? { isActive: true } : undefined,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { shops: true } } },
  });
  return rows.map(({ _count, createdAt: _c, updatedAt: _u, ...c }) => ({ ...c, shops: _count.shops }));
}
