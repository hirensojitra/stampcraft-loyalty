import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { luckyDrawAdminList, runLuckyDraw } from "@/lib/lucky-draw";

export const runtime = "nodejs";

/** The lucky draw: one ticket wins the big prize. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  await runLuckyDraw(user.shopId, id);
  return json({ draws: await luckyDrawAdminList(user.shopId) });
});
