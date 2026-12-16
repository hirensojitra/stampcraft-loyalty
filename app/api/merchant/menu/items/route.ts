import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { itemSchema } from "@/lib/menu-input";
import { ownSection } from "@/lib/menu-server";

export const runtime = "nodejs";

export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, itemSchema);
  await assertCanEdit(user.shopId);
  await ownSection(user.shopId, body.sectionId);
  const last = await prisma.menuItem.aggregate({ where: { sectionId: body.sectionId }, _max: { sortOrder: true } });
  const item = await prisma.menuItem.create({
    data: {
      shopId: user.shopId,
      sectionId: body.sectionId,
      name: body.name,
      nameGu: body.nameGu || null,
      description: body.description || null,
      price: body.price ?? null,
      imageUrl: body.imageUrl || null,
      diet: body.diet ?? null,
      isAvailable: body.isAvailable ?? true,
      redeemable: body.redeemable ?? false,
      sortOrder: (last._max.sortOrder ?? -1) + 1,
    },
  });
  return json({ item }, { status: 201 });
});
