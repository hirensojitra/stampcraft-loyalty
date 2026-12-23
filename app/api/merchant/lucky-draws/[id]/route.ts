import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit } from "@/lib/billing";
import { luckyDrawSchema, luckyDrawStatus, MAX_DRAW_DAYS } from "@/lib/lucky-draw-input";
import { luckyDrawAdminList, luckyDrawData, findLuckyDraw, prizeRows } from "@/lib/lucky-draw";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.union([z.object({ action: z.enum(["stop", "archive", "restore"]) }), luckyDrawSchema]);

/** Edit a lucky draw that hasn't been drawn, stop a running one early, or archive or bring back an ended one. */
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  const body = await parseBody(req, patchSchema);
  await assertCanEdit(user.shopId);
  const c = await findLuckyDraw(user.shopId, id);
  const status = luckyDrawStatus(c);

  // The archive only hides a draw: winners keep their claim codes and the show can still be played.
  if ("action" in body && body.action !== "stop") {
    if (status === "running" || status === "upcoming") throw new HttpError(409, "Stop the lucky draw before archiving it", "DRAW_NOT_ENDED");
    await prisma.luckyDraw.update({
      where: { id },
      data: body.action === "archive" ? { archivedAt: new Date() } : { archivedAt: null, keepShown: true },
    });
    return json({ draws: await luckyDrawAdminList(user.shopId) });
  }
  if (status === "drawn") throw new HttpError(409, "The winners were already drawn", "DRAW_DONE");

  if ("action" in body) {
    if (status !== "running" && status !== "upcoming") throw new HttpError(409, "This lucky draw has already ended", "VALIDATION");
    await prisma.luckyDraw.update({ where: { id }, data: { stoppedAt: new Date() } });
  } else {
    const data = luckyDrawData(body);
    if (data.endsAt.getTime() - data.startsAt.getTime() > MAX_DRAW_DAYS * 24 * 3600 * 1000) {
      throw new HttpError(400, `A lucky draw can run for ${MAX_DRAW_DAYS} days at most`, "VALIDATION");
    }
    // Once tickets are out, the start can't move later than the first bill.
    const first = await prisma.luckyDrawBill.findFirst({ where: { drawId: id }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
    if (first && data.startsAt > first.createdAt) throw new HttpError(400, "Bills were already counted, so the start date can't move later", "VALIDATION");
    // Prizes are only fixed at the draw, so until then the list is simply replaced.
    await prisma.$transaction([
      prisma.luckyDrawPrize.deleteMany({ where: { drawId: id } }),
      prisma.luckyDraw.update({ where: { id }, data: { ...data, prizes: { create: prizeRows(body.prizes) } } }),
    ]);
  }
  return json({ draws: await luckyDrawAdminList(user.shopId) });
});

/** Only a lucky draw with no bills yet can be deleted. */
export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  await assertCanEdit(user.shopId);
  await findLuckyDraw(user.shopId, id);
  const bills = await prisma.luckyDrawBill.count({ where: { drawId: id } });
  if (bills) throw new HttpError(409, "Bills were already counted in this lucky draw. Stop it instead.", "DRAW_HAS_BILLS");
  await prisma.luckyDraw.delete({ where: { id } });
  return json({ draws: await luckyDrawAdminList(user.shopId) });
});
