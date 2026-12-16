import { prisma } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";

export const runtime = "nodejs";

/** Removes a saved rule. Offers keep their own copy of the values, so nothing else changes. */
export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  await assertCanEdit(user.shopId);
  const res = await prisma.stampRule.deleteMany({ where: { id, shopId: user.shopId } });
  if (res.count === 0) throw new HttpError(404, "Rule not found", "NOT_FOUND");
  return json({ ok: true });
});
