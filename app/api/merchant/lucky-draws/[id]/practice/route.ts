import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { practiceLuckyDraw } from "@/lib/lucky-draw";

export const runtime = "nodejs";

/** A practice draw: the ready check and sample winners for the draw show. Nothing is saved. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  return json(await practiceLuckyDraw(user.shopId, id));
});
