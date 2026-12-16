import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { itemSchema, moveSchema } from "@/lib/menu-input";
import { moveRow, ownItem, ownSection } from "@/lib/menu-server";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

const blank = <T,>(v: T | null | undefined) => (v === undefined ? undefined : v || null);

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  const body = await parseBody(req, itemSchema.partial().merge(moveSchema.partial()));
  await assertCanEdit(user.shopId);
  const item = await ownItem(user.shopId, id);
  if (body.sectionId && body.sectionId !== item.sectionId) await ownSection(user.shopId, body.sectionId);
  if (body.move) await moveRow("item", user.shopId, id, body.move, item.sectionId);
  const updated = await prisma.menuItem.update({
    where: { id },
    data: {
      sectionId: body.sectionId,
      name: body.name,
      nameGu: blank(body.nameGu),
      description: blank(body.description),
      price: body.price,
      imageUrl: blank(body.imageUrl),
      diet: body.diet,
      isAvailable: body.isAvailable,
      redeemable: body.redeemable,
    },
  });
  return json({ item: updated });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  await assertCanEdit(user.shopId);
  await ownItem(user.shopId, id);
  await prisma.menuItem.delete({ where: { id } });
  return json({ ok: true });
});
