import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { prizeSchema } from "@/lib/scratch-input";
import { assertChanceFits, scratchAdminView } from "@/lib/scratch-admin";

export const runtime = "nodejs";

export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, prizeSchema);
  await assertCanEdit(user.shopId);
  if (body.isActive !== false) await assertChanceFits(user.shopId, body.chance);
  const last = await prisma.scratchPrize.aggregate({ where: { shopId: user.shopId }, _max: { sortOrder: true } });
  await prisma.scratchPrize.create({
    data: {
      shopId: user.shopId,
      title: body.title,
      titleGu: body.titleGu || null,
      imageUrl: body.imageUrl || null,
      chance: body.chance,
      stock: body.stock ?? null,
      isActive: body.isActive ?? true,
      sortOrder: (last._max.sortOrder ?? -1) + 1,
    },
  });
  return json(await scratchAdminView(user.shopId), { status: 201 });
});
