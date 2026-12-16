import "server-only";
import { prisma } from "./db";
import { HttpError } from "./http";

/** Everything the owner edits, empty sections included. */
export async function ownerMenu(shopId: string) {
  return prisma.menuSection.findMany({
    where: { shopId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { items: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
  });
}

export async function ownSection(shopId: string, id: string) {
  const section = await prisma.menuSection.findFirst({ where: { id, shopId } });
  if (!section) throw new HttpError(404, "Section not found", "NOT_FOUND");
  return section;
}

export async function ownItem(shopId: string, id: string) {
  const item = await prisma.menuItem.findFirst({ where: { id, shopId } });
  if (!item) throw new HttpError(404, "Item not found", "NOT_FOUND");
  return item;
}

/** Swaps a row with its neighbour, renumbering the list so the order is always clean. */
export async function moveRow(kind: "section" | "item", shopId: string, id: string, dir: "up" | "down", sectionId?: string) {
  const rows =
    kind === "section"
      ? await prisma.menuSection.findMany({ where: { shopId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } })
      : await prisma.menuItem.findMany({ where: { shopId, sectionId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } });
  const i = rows.findIndex((r) => r.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  await prisma.$transaction(
    rows.map((r, n) =>
      kind === "section"
        ? prisma.menuSection.update({ where: { id: r.id }, data: { sortOrder: n } })
        : prisma.menuItem.update({ where: { id: r.id }, data: { sortOrder: n } }),
    ),
  );
}
