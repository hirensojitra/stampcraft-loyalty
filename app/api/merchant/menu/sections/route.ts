import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { sectionSchema } from "@/lib/menu-input";

export const runtime = "nodejs";

export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, sectionSchema);
  await assertCanEdit(user.shopId);
  const last = await prisma.menuSection.aggregate({ where: { shopId: user.shopId }, _max: { sortOrder: true } });
  const section = await prisma.menuSection.create({
    data: { shopId: user.shopId, name: body.name, nameGu: body.nameGu || null, sortOrder: (last._max.sortOrder ?? -1) + 1 },
  });
  return json({ section: { ...section, items: [] } }, { status: 201 });
});
