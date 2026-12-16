import { prisma } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { expireWins, normalizeCode, shopWinInclude, toShopWinItem, unredeemWin } from "@/lib/wins";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** One reward, by id or claim code (what staff type at the counter). */
export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireShopUser();
  const { id } = await params;
  const code = normalizeCode(id);
  await expireWins({ shopId: user.shopId, OR: [{ id }, { claimCode: code }] });
  const win = await prisma.win.findFirst({
    where: { shopId: user.shopId, status: { not: "CANCELLED" }, OR: [{ id }, { claimCode: code }] },
    include: shopWinInclude,
  });
  if (!win) throw new HttpError(404, "No reward with this code at this shop", "WIN_NOT_FOUND");
  return json({ win: toShopWinItem(win, user) });
});

/** Undo "Mark as redeemed". */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireShopUser();
  const { id } = await params;
  await unredeemWin({ shopId: user.shopId, userId: user.userId, role: user.role, winId: id });
  const win = await prisma.win.findUniqueOrThrow({ where: { id }, include: shopWinInclude });
  return json({ win: toShopWinItem(win, user) });
});
