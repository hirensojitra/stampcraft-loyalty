import "server-only";
import { prisma } from "./db";
import { setupChecklists, shopSubscription } from "./billing";
import type { SetupStep, SubscriptionState } from "./billing-shared";

export interface OwnerAccount {
  subscription: SubscriptionState & { planName: string | null };
  limits: { maxStaff: number | null; maxOffers: number | null; rewardImages: boolean; welcomeStamps: boolean; standeePro: boolean };
  setup: SetupStep[];
  announcements: { id: string; title: string; body: string | null; tone: string }[];
}

/** Everything the owner's dashboard needs to know about the shop's plan, in one call. */
export async function ownerAccount(shopId: string): Promise<OwnerAccount> {
  const now = new Date();
  const [subscription, shop, setup, announcements] = await Promise.all([
    shopSubscription(shopId),
    prisma.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { maxStaff: true, maxOffers: true, rewardImagesAllowed: true, welcomeStampsAllowed: true, standeeProAllowed: true },
    }),
    setupChecklists([shopId]),
    prisma.announcement.findMany({
      where: { isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      orderBy: { startsAt: "desc" },
      take: 3,
      select: { id: true, title: true, body: true, tone: true },
    }),
  ]);
  return {
    subscription,
    limits: {
      maxStaff: shop.maxStaff,
      maxOffers: shop.maxOffers,
      rewardImages: shop.rewardImagesAllowed,
      standeePro: shop.standeeProAllowed,
      welcomeStamps: shop.welcomeStampsAllowed,
    },
    setup: setup.get(shopId) ?? [],
    announcements,
  };
}
