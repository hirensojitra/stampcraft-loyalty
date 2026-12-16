import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { assertCanEdit, shopLimits } from "@/lib/billing";
import { createOfferSchema } from "@/lib/offer-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireOwner();
  const offers = await prisma.offer.findMany({
    where: { shopId: user.shopId },
    include: { rewards: { orderBy: { stampsRequired: "asc" } }, _count: { select: { cards: true } } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return json({
    offers: offers.map((o) => ({
      id: o.id,
      title: o.title,
      titleGu: o.titleGu,
      description: o.description,
      bannerUrl: o.bannerUrl,
      totalStamps: o.totalStamps,
      stampIcon: o.stampIcon,
      welcomeStamps: o.welcomeStamps,
      waitHours: o.waitHours,
      instantAmount: o.instantAmount,
      isActive: o.isActive,
      sortOrder: o.sortOrder,
      cardCount: o._count.cards,
      rewards: o.rewards.map((r) => ({
        id: r.id,
        stampsRequired: r.stampsRequired,
        rewardTitle: r.rewardTitle,
        rewardNote: r.rewardNote,
        imageUrl: r.imageUrl,
      })),
    })),
  });
});

export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, createOfferSchema);
  await assertCanEdit(user.shopId);
  const limits = await shopLimits(user.shopId);
  if (body.isActive && limits.maxOffers != null) {
    const live = await prisma.offer.count({ where: { shopId: user.shopId, isActive: true } });
    if (live >= limits.maxOffers) {
      throw new HttpError(403, `Your plan allows ${limits.maxOffers} live offer${limits.maxOffers === 1 ? "" : "s"}. Turn one off or upgrade your plan.`, "PLAN_LIMIT");
    }
  }
  if (!limits.rewardImagesAllowed && body.rewards.some((r) => r.imageUrl)) {
    throw new HttpError(403, "Reward photos are not part of your plan", "PLAN_LIMIT");
  }
  if (!limits.welcomeStampsAllowed && (body.welcomeStamps ?? 0) > 0) {
    throw new HttpError(403, "Welcome stamps are not part of your plan", "PLAN_LIMIT");
  }
  const offer = await prisma.offer.create({
    data: {
      shopId: user.shopId,
      title: body.title,
      titleGu: body.titleGu || null,
      description: body.description || null,
      bannerUrl: body.bannerUrl || null,
      totalStamps: body.totalStamps,
      stampIcon: body.stampIcon,
      welcomeStamps: body.welcomeStamps ?? 0,
      waitHours: body.waitHours ?? null,
      instantAmount: body.instantAmount ?? null,
      isActive: body.isActive,
      sortOrder: body.sortOrder,
      rewards: {
        create: body.rewards.map((r) => ({
          shopId: user.shopId,
          stampsRequired: r.stampsRequired,
          rewardTitle: r.rewardTitle,
          rewardNote: r.rewardNote || null,
          imageUrl: r.imageUrl || null,
        })),
      },
    },
  });
  return json({ id: offer.id }, { status: 201 });
});
