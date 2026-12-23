import "server-only";
import { effectiveSkin } from "./skins";
import type { Customer, CustomerCard, Offer, OfferReward, Shop, StampRequest } from "@prisma/client";
import type {
  CardState,
  OpeningHours,
  PublicOffer,
  PublicShop,
  QueueItem,
  SocialLinks,
} from "./types";

type ShopWithCategory = Shop & { category?: { name: string; nameGu: string | null; icon: string | null } | null };

export function toPublicShop(shop: ShopWithCategory): PublicShop {
  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    nameGu: shop.nameGu,
    tagline: shop.tagline,
    logoUrl: shop.logoUrl,
    address: shop.address,
    lat: shop.lat,
    lng: shop.lng,
    openingHours: (shop.openingHours ?? {}) as OpeningHours,
    socialLinks: (shop.socialLinks ?? {}) as SocialLinks,
    themeAccent: shop.themeAccent,
    skin: effectiveSkin(shop.customerSkin, shop.allowedSkins),
    geofenceMeters: shop.geofenceMeters,
    pinBillRequired: shop.pinBillRequired,
    stampsPerBill: shop.stampsPerBill,
    phoneStampBy: shop.phoneStampBy,
    showSocialProof: shop.showSocialProof,
    cooldownHours: shop.cooldownHours,
    category: shop.category ? { name: shop.category.name, nameGu: shop.category.nameGu, icon: shop.category.icon } : null,
    modules: {
      stamp: shop.stampEnabled,
      scratch: shop.scratchEnabled && shop.scratchAllowed && shop.stampEnabled,
      menu: shop.menuEnabled && shop.menuAllowed,
      luckyDraw: shop.luckyDrawEnabled && shop.luckyDrawAllowed && shop.stampEnabled,
    },
  };
}

export function toPublicOffer(offer: Offer & { rewards: OfferReward[] }): PublicOffer {
  return {
    id: offer.id,
    title: offer.title,
    titleGu: offer.titleGu,
    description: offer.description,
    bannerUrl: offer.bannerUrl,
    totalStamps: offer.totalStamps,
    stampIcon: offer.stampIcon,
    welcomeStamps: offer.welcomeStamps,
    waitHours: offer.waitHours,
    instantAmount: offer.instantAmount,
    rewards: [...offer.rewards]
      .sort((a, b) => a.stampsRequired - b.stampsRequired)
      .map((r) => ({
        id: r.id,
        stampsRequired: r.stampsRequired,
        rewardTitle: r.rewardTitle,
        rewardNote: r.rewardNote,
        imageUrl: r.imageUrl,
      })),
  };
}

export function toCardState(card: CustomerCard): CardState {
  return {
    offerId: card.offerId,
    currentStamps: card.currentStamps,
    completedCycles: card.completedCycles,
    redeemedRewardIds: card.redeemedRewardIds,
  };
}

export type QueueRequest = StampRequest & {
  customer: Customer & { cards: CustomerCard[] };
  offer: Offer;
  reward: OfferReward | null;
};

export const queueInclude = {
  customer: { include: { cards: true } },
  offer: true,
  reward: true,
} as const;

export function toQueueItem(req: QueueRequest): QueueItem {
  const card = req.customer.cards.find((c) => c.offerId === req.offerId);
  return {
    id: req.id,
    type: req.type,
    status: req.status,
    createdAt: req.createdAt.toISOString(),
    expiresAt: req.expiresAt.toISOString(),
    offer: { id: req.offer.id, title: req.offer.title, totalStamps: req.offer.totalStamps, instantAmount: req.offer.instantAmount },
    reward: req.reward
      ? { id: req.reward.id, rewardTitle: req.reward.rewardTitle, stampsRequired: req.reward.stampsRequired }
      : null,
    customer: {
      id: req.customer.id,
      name: req.customer.name,
      phone: req.customer.phone,
      totalVisits: req.customer.totalVisits,
      verified: Boolean(req.customer.waVerifiedAt),
    },
    currentStamps: card?.currentStamps ?? 0,
  };
}
