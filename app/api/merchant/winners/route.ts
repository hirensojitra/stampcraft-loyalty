import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { expireWins, normalizeCode, shopWinInclude, toShopWinItem } from "@/lib/wins";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Winners for the counter: filter by source and status, search by code, name or number. */
export const GET = handle(async (req: Request) => {
  const user = await requireShopUser();
  const params = new URL(req.url).searchParams;
  const source = params.get("source");
  const status = params.get("status");
  const q = (params.get("q") ?? "").trim();
  await expireWins({ shopId: user.shopId });

  const where: Prisma.WinWhereInput = { shopId: user.shopId, status: { not: "CANCELLED" } };
  if (source === "STAMP_CARD" || source === "SCRATCH_CARD" || source === "LUCKY_DRAW") where.source = source;
  if (status === "PENDING" || status === "REDEEMED" || status === "EXPIRED") where.status = status;
  if (q) {
    const digits = q.replace(/\D/g, "");
    const code = normalizeCode(q);
    where.OR = [
      { customer: { name: { contains: q, mode: "insensitive" } } },
      ...(digits.length >= 3 ? [{ customer: { phone: { contains: digits } } }] : []),
      ...(code.length >= 3 ? [{ claimCode: { startsWith: code } }] : []),
      { rewardTitle: { contains: q, mode: "insensitive" } },
    ];
  }

  const [wins, counts] = await Promise.all([
    prisma.win.findMany({ where, orderBy: { wonAt: "desc" }, take: 300, include: shopWinInclude }),
    prisma.win.groupBy({ by: ["status"], where: { shopId: user.shopId, status: { not: "CANCELLED" } }, _count: { _all: true } }),
  ]);
  return json({
    wins: wins.map((w) => toShopWinItem(w, user)),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
  });
});
