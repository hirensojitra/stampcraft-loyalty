import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { luckyDrawSchema, MAX_DRAW_DAYS } from "@/lib/lucky-draw-input";
import { luckyDrawAdminList, luckyDrawData, prizeRows } from "@/lib/lucky-draw";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireOwner();
  return json({ draws: await luckyDrawAdminList(user.shopId) });
});

export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, luckyDrawSchema);
  await assertCanEdit(user.shopId);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId }, select: { luckyDrawAllowed: true } });
  if (!shop.luckyDrawAllowed) throw new HttpError(403, "Lucky draws aren't in your plan", "MODULE_NOT_IN_PLAN");
  const data = luckyDrawData(body);
  if (data.endsAt.getTime() - data.startsAt.getTime() > MAX_DRAW_DAYS * 24 * 3600 * 1000) {
    throw new HttpError(400, `A lucky draw can run for ${MAX_DRAW_DAYS} days at most`, "VALIDATION");
  }
  if (data.endsAt.getTime() <= Date.now()) throw new HttpError(400, "The end date has already passed", "VALIDATION");
  await prisma.luckyDraw.create({ data: { ...data, shopId: user.shopId, prizes: { create: prizeRows(body.prizes) } } });
  return json({ draws: await luckyDrawAdminList(user.shopId) });
});
