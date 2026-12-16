import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { moveSchema, sectionSchema } from "@/lib/menu-input";
import { moveRow, ownSection } from "@/lib/menu-server";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  const body = await parseBody(req, sectionSchema.partial().merge(moveSchema.partial()));
  await assertCanEdit(user.shopId);
  await ownSection(user.shopId, id);
  if (body.move) await moveRow("section", user.shopId, id, body.move);
  const section = await prisma.menuSection.update({
    where: { id },
    data: { name: body.name, nameGu: body.nameGu === undefined ? undefined : body.nameGu || null },
  });
  return json({ section });
});

/** Deletes the section and every item in it. */
export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  await assertCanEdit(user.shopId);
  await ownSection(user.shopId, id);
  await prisma.menuSection.delete({ where: { id } });
  return json({ ok: true });
});
