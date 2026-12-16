import "server-only";
import { prisma } from "./db";
import { HttpError } from "./http";
import { expireScratchCards } from "./scratch";

/** Active prizes together can't promise more than a 100% chance. */
export async function assertChanceFits(shopId: string, chance: number, exceptId?: string) {
  const others = await prisma.scratchPrize.aggregate({
    where: { shopId, isActive: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    _sum: { chance: true },
  });
  const total = Math.round(((others._sum.chance ?? 0) + chance) * 100) / 100;
  if (total > 100) throw new HttpError(400, `Prize chances add up to ${total}%. Keep the total at 100% or less.`, "CHANCE_OVER_100");
}

export async function scratchAdminView(shopId: string) {
  await expireScratchCards({ shopId });
  const [shop, prizes, given, scratched, won, redeemed, expired] = await Promise.all([
    prisma.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: {
        scratchEnabled: true,
        scratchAllowed: true,
        stampEnabled: true,
        scratchPerVisit: true,
        scratchMilestones: true,
        scratchLimitCount: true,
        scratchLimitPeriod: true,
        scratchExpiryHours: true,
        scratchStyle: true,
      },
    }),
    prisma.scratchPrize.findMany({
      where: { shopId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: { _count: { select: { cards: { where: { isWin: true } } } } },
    }),
    prisma.scratchCard.count({ where: { shopId } }),
    prisma.scratchCard.count({ where: { shopId, scratchedAt: { not: null } } }),
    prisma.scratchCard.count({ where: { shopId, isWin: true, scratchedAt: { not: null } } }),
    prisma.win.count({ where: { shopId, source: "SCRATCH_CARD", status: "REDEEMED" } }),
    prisma.scratchCard.count({ where: { shopId, expiredAt: { not: null } } }),
  ]);
  return {
    settings: shop,
    prizes: prizes.map(({ _count, ...p }) => ({ ...p, createdAt: p.createdAt.toISOString(), won: _count.cards })),
    stats: { given, scratched, waiting: given - scratched - expired, won, lost: scratched - won, redeemed, expired },
  };
}

export type ScratchAdminView = Awaited<ReturnType<typeof scratchAdminView>>;
