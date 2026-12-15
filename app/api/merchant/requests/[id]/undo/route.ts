import { handle, json } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { reverseRequest } from "@/lib/stamps";

export const runtime = "nodejs";

/** Undo (staff: their own, within a minute) or reverse (owner: any accepted request). */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireShopUser();
  return json(await reverseRequest({ requestId: id, shopId: user.shopId, userId: user.userId, role: user.role }));
});
