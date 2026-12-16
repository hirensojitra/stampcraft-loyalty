import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit, shopLimits } from "@/lib/billing";
import { rewardIssues, updateOfferSchema, welcomeStampsIssue } from "@/lib/offer-input";

export const runtime = "nodejs";

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireOwner();
  const body = await parseBody(req, updateOfferSchema);

  const offer = await prisma.offer.findFirst({ where: { id, shopId: user.shopId }, include: { rewards: true } });
  if (!offer) throw new HttpError(404, "Offer not found", "NOT_FOUND");
  await assertCanEdit(user.shopId);
  const limits = await shopLimits(user.shopId);
  if (body.isActive && !offer.isActive && limits.maxOffers != null) {
    const live = await prisma.offer.count({ where: { shopId: user.shopId, isActive: true } });
    if (live >= limits.maxOffers) {
      throw new HttpError(403, `Your plan allows ${limits.maxOffers} live offer${limits.maxOffers === 1 ? "" : "s"}. Turn one off or upgrade your plan.`, "PLAN_LIMIT");
    }
  }
  if (!limits.rewardImagesAllowed && body.rewards) {
    const had = new Set(offer.rewards.map((r) => r.imageUrl).filter(Boolean));
    if (body.rewards.some((r) => r.imageUrl && !had.has(r.imageUrl))) {
      throw new HttpError(403, "Reward photos are not part of your plan", "PLAN_LIMIT");
    }
  }
  if (!limits.welcomeStampsAllowed && body.welcomeStamps !== undefined && body.welcomeStamps > offer.welcomeStamps) {
    throw new HttpError(403, "Welcome stamps are not part of your plan", "PLAN_LIMIT");
  }

  const totalStamps = body.totalStamps ?? offer.totalStamps;
  const rewards = body.rewards;
  if (rewards) {
    const issues = rewardIssues(rewards, totalStamps);
    if (issues.length) throw new HttpError(400, issues[0]!.message, "VALIDATION");
  } else if (body.totalStamps !== undefined) {
    const tooHigh = offer.rewards.find((r) => r.stampsRequired > totalStamps);
    if (tooHigh) throw new HttpError(400, "A reward needs more stamps than the card has", "VALIDATION");
  }

  const welcomeIssue = welcomeStampsIssue(body.welcomeStamps ?? offer.welcomeStamps, rewards ?? offer.rewards);
  if (welcomeIssue) throw new HttpError(400, welcomeIssue, "VALIDATION");

  await prisma.$transaction(async (tx) => {
    await tx.offer.update({
      where: { id: offer.id },
      data: {
        title: body.title,
        titleGu: body.titleGu === undefined ? undefined : body.titleGu || null,
        description: body.description === undefined ? undefined : body.description || null,
        bannerUrl: body.bannerUrl === undefined ? undefined : body.bannerUrl || null,
        totalStamps: body.totalStamps,
        stampIcon: body.stampIcon,
        welcomeStamps: body.welcomeStamps,
        waitHours: body.waitHours,
        instantAmount: body.instantAmount,
        isActive: body.isActive,
        sortOrder: body.sortOrder,
      },
    });

    if (rewards) {
      // Sync rewards in place so redemption history and card progress keep their reward IDs.
      const existingIds = new Set(offer.rewards.map((r) => r.id));
      const keepIds = new Set(rewards.filter((r) => r.id && existingIds.has(r.id)).map((r) => r.id!));
      const removed = offer.rewards.filter((r) => !keepIds.has(r.id)).map((r) => r.id);
      if (removed.length) await tx.offerReward.deleteMany({ where: { id: { in: removed }, offerId: offer.id } });

      for (const r of rewards) {
        const data = {
          stampsRequired: r.stampsRequired,
          rewardTitle: r.rewardTitle,
          rewardNote: r.rewardNote || null,
          imageUrl: r.imageUrl || null,
        };
        if (r.id && keepIds.has(r.id)) {
          await tx.offerReward.update({ where: { id: r.id }, data });
        } else {
          await tx.offerReward.create({ data: { ...data, offerId: offer.id, shopId: user.shopId } });
        }
      }
    }
  });

  return json({ ok: true });
});
