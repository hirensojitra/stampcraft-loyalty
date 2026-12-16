import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { prizeSchema } from "@/lib/scratch-input";
import { assertChanceFits, scratchAdminView } from "@/lib/scratch-admin";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

async function ownPrize(shopId: string, id: string) {
  const prize = await prisma.scratchPrize.findFirst({ where: { id, shopId } });
  if (!prize) throw new HttpError(404, "Prize not found", "NOT_FOUND");
  return prize;
}

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  const body = await parseBody(req, prizeSchema.partial());
  await assertCanEdit(user.shopId);
  const prize = await ownPrize(user.shopId, id);
  const active = body.isActive ?? prize.isActive;
  if (active) await assertChanceFits(user.shopId, body.chance ?? prize.chance, id);
  await prisma.scratchPrize.update({
    where: { id },
    data: {
      title: body.title,
      titleGu: body.titleGu === undefined ? undefined : body.titleGu || null,
      imageUrl: body.imageUrl === undefined ? undefined : body.imageUrl || null,
      chance: body.chance,
      stock: body.stock,
      isActive: body.isActive,
    },
  });
  return json(await scratchAdminView(user.shopId));
});

/**
 * Cards already given keep their outcome (the prize name is stored on the card), so a
 * deleted prize can still be shown and handed over.
 */
export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  await assertCanEdit(user.shopId);
  await ownPrize(user.shopId, id);
  await prisma.scratchPrize.delete({ where: { id } });
  return json(await scratchAdminView(user.shopId));
});
