/**
 * One-off move to Winners (Phase 4). Safe to run more than once.
 *
 * 1. Rewards customers had unlocked but not claimed become Winners entries (ready to claim),
 *    and full cards start their next round, as they do from now on.
 * 2. Rewards already handed over the old way are copied in as redeemed, for history and counts.
 * 3. Old "redeem" requests still waiting at the counter are closed: the reward is in Winners now.
 *
 *   npx tsx scripts/migrate-winners.ts          (dry run: counts only)
 *   npx tsx scripts/migrate-winners.ts --apply
 */
import { randomInt } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

async function code(): Promise<string> {
  for (;;) {
    let c = "";
    for (let i = 0; i < 6; i++) c += ALPHABET[randomInt(ALPHABET.length)];
    if (!(await prisma.win.findUnique({ where: { claimCode: c }, select: { id: true } }))) return c;
  }
}

async function main() {
  let unlocked = 0;
  let reset = 0;
  let history = 0;

  // 1. Unlocked, unclaimed rewards.
  const cards = await prisma.customerCard.findMany({ include: { offer: { include: { rewards: true } }, shop: true } });
  for (const card of cards) {
    const ready = card.offer.rewards
      .filter((r) => card.currentStamps >= r.stampsRequired && !card.redeemedRewardIds.includes(r.id))
      .sort((a, b) => a.stampsRequired - b.stampsRequired);
    const full = card.currentStamps >= card.offer.totalStamps;
    if (!ready.length && !full) continue;
    unlocked += ready.length;
    if (full) reset++;
    if (!apply) continue;
    await prisma.$transaction(async (tx) => {
      for (const r of ready) {
        await tx.win.create({
          data: {
            shopId: card.shopId,
            customerId: card.customerId,
            source: "STAMP_CARD",
            sourceId: card.id,
            offerId: card.offerId,
            rewardId: r.id,
            rewardTitle: r.rewardTitle,
            imageUrl: r.imageUrl,
            claimCode: await code(),
            expiresAt: card.shop.winExpiryDays ? new Date(Date.now() + card.shop.winExpiryDays * 864e5) : null,
          },
        });
      }
      await tx.customerCard.update({
        where: { id: card.id },
        data: full
          ? { currentStamps: 0, completedCycles: { increment: 1 }, redeemedRewardIds: [] }
          : { redeemedRewardIds: [...card.redeemedRewardIds, ...ready.map((r) => r.id)] },
      });
    });
  }

  // 2. Rewards handed over before Winners.
  const done = await prisma.stampRequest.findMany({
    where: { type: "REDEEM", status: "APPROVED", reversedAt: null },
    include: { reward: true },
  });
  for (const req of done) {
    if (await prisma.win.findFirst({ where: { sourceId: req.id }, select: { id: true } })) continue;
    history++;
    if (!apply) continue;
    await prisma.win.create({
      data: {
        shopId: req.shopId,
        customerId: req.customerId,
        source: "STAMP_CARD",
        sourceId: req.id,
        offerId: req.offerId,
        rewardId: req.rewardId,
        rewardTitle: req.reward?.rewardTitle ?? "Reward",
        imageUrl: req.reward?.imageUrl ?? null,
        claimCode: await code(),
        status: "REDEEMED",
        wonAt: req.createdAt,
        redeemedAt: req.handledAt ?? req.createdAt,
        redeemedById: req.handledById,
      },
    });
  }

  // 3. Old redeem requests still open.
  const open = await prisma.stampRequest.count({ where: { type: "REDEEM", status: "PENDING" } });
  if (apply && open) await prisma.stampRequest.updateMany({ where: { type: "REDEEM", status: "PENDING" }, data: { status: "EXPIRED" } });

  console.log(
    `${apply ? "Done" : "Dry run"}: ${unlocked} unlocked reward(s) to Winners, ${reset} full card(s) restarted, ` +
      `${history} past handover(s) copied, ${open} open redeem request(s) closed.`,
  );
  if (!apply) console.log("Run again with --apply to make these changes.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
