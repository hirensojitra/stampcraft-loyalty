import { handle, json } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { reverseVisit } from "@/lib/visits";

export const runtime = "nodejs";

/** Undo a counter visit (staff: their own, within a minute; the owner: any time). */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireShopUser();
  return json(await reverseVisit({ visitId: id, shopId: user.shopId, userId: user.userId, role: user.role }));
});
