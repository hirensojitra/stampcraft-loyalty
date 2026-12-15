import "server-only";
import { prisma } from "./db";
import { getWaConfig, rewardAlertsThisMonth } from "./whatsapp";

/** What a shop owner may see about WhatsApp: no credentials, only their own shop's state. */
export async function ownerWhatsAppView(shopId: string) {
  const [config, shop, used] = await Promise.all([
    getWaConfig(),
    prisma.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { waRewardAlertsAllowed: true, waRewardAlertsEnabled: true, waMonthlyLimit: true },
    }),
    rewardAlertsThisMonth(shopId),
  ]);
  return {
    testMode: config.mockMode,
    platformRewardAlerts: config.rewardAlertsEnabled,
    allowed: shop.waRewardAlertsAllowed,
    enabled: shop.waRewardAlertsEnabled,
    limit: shop.waMonthlyLimit,
    sentThisMonth: used,
  };
}

export type OwnerWhatsAppView = Awaited<ReturnType<typeof ownerWhatsAppView>>;
