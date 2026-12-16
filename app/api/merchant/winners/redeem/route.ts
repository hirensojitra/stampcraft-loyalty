import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { redeemWin, shopWinInclude, toShopWinItem } from "@/lib/wins";

export const runtime = "nodejs";

const schema = z.object({ id: z.string().min(1).max(40).optional(), code: z.string().min(3).max(20).optional() });

/** "Mark as redeemed", by the reward's id or its claim code. */
export const POST = handle(async (req: Request) => {
  const user = await requireShopUser();
  const body = await parseBody(req, schema);
  if (!body.id && !body.code) throw new HttpError(400, "Enter the claim code", "VALIDATION");
  const id = await redeemWin({ shopId: user.shopId, userId: user.userId, winId: body.id, code: body.code });
  const win = await prisma.win.findUniqueOrThrow({ where: { id }, include: shopWinInclude });
  return json({ win: toShopWinItem(win, user) });
});
