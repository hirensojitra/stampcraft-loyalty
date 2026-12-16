// Types shared by server and client code. Keep free of server-only imports.
import type { SkinId } from "./skins";

export type RequestStatus = "PENDING" | "APPROVED" | "DECLINED" | "EXPIRED" | "REVERSED";
export type RequestType = "STAMP" | "REDEEM";
export type RoleName = "SUPER_ADMIN" | "SHOP_OWNER" | "STAFF";

export const WEEK_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export interface DayHours {
  open: string;
  close: string;
  closed: boolean;
}

export type OpeningHours = Partial<Record<WeekDay, DayHours>>;

export interface SocialLinks {
  googleReview?: string;
  instagram?: string;
  facebook?: string;
  youtube?: string;
  whatsapp?: string;
}

export interface PublicReward {
  id: string;
  stampsRequired: number;
  rewardTitle: string;
  rewardNote: string | null;
  /** Square reward photo, or null. */
  imageUrl: string | null;
}

export interface PublicOffer {
  id: string;
  title: string;
  titleGu: string | null;
  description: string | null;
  bannerUrl: string | null;
  totalStamps: number;
  stampIcon: string;
  /** Stamps a new customer starts with. */
  welcomeStamps: number;
  rewards: PublicReward[];
}

export interface PublicShop {
  id: string;
  slug: string;
  name: string;
  nameGu: string | null;
  tagline: string | null;
  logoUrl: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  openingHours: OpeningHours;
  socialLinks: SocialLinks;
  themeAccent: string;
  /** Customer card style in effect (a locked choice falls back to Classic). */
  skin: SkinId;
  geofenceMeters: number | null;
  /** Owner switch: show real "N customers got this" counts on the card. */
  showSocialProof: boolean;
  cooldownHours: number;
}

export interface CardState {
  offerId: string;
  currentStamps: number;
  completedCycles: number;
  redeemedRewardIds: string[];
}

export interface PendingInfo {
  id: string;
  type: RequestType;
  rewardId: string | null;
  expiresAt: string;
}

export interface CustomerView {
  shop: PublicShop;
  offers: PublicOffer[];
  customer: { name: string; phone: string; totalVisits: number } | null;
  cards: Record<string, CardState>;
  pending: Record<string, PendingInfo>;
  /** Seconds until another STAMP can be claimed, per offer. */
  cooldowns: Record<string, number>;
  devMock: boolean;
  /** Offer the Google review prompt after the next approved stamp. */
  askReview: boolean;
  /** Verified, but new to this shop and no name yet: ask for it before the card. */
  needsName: boolean;
  /** Real counts of customers who received each reward in the last 30 days (only when the shop allows it and the count is meaningful). */
  socialProof: Record<string, number>;
}

export interface QueueItem {
  id: string;
  type: RequestType;
  status: RequestStatus;
  createdAt: string;
  expiresAt: string;
  offer: { id: string; title: string; totalStamps: number };
  reward: { id: string; rewardTitle: string; stampsRequired: number } | null;
  customer: { id: string; name: string; phone: string; totalVisits: number; verified: boolean };
  currentStamps: number;
}

export type RealtimeEvent =
  | { type: "ready" }
  | { type: "request.created"; request: QueueItem; requeued?: boolean }
  | {
      type: "request.updated";
      requestId: string;
      shopId: string;
      offerId: string;
      requestType: RequestType;
      status: RequestStatus;
      card?: CardState;
      rewardTitle?: string;
    };

/** A request handled at the counter today, for the owner's activity list and undo. */
export interface ActivityItem {
  id: string;
  type: RequestType;
  status: RequestStatus;
  fromCounter: boolean;
  handledAt: string;
  customer: { name: string; phone: string };
  offerTitle: string;
  rewardTitle: string | null;
  billAmount: number | null;
  note: string | null;
  handledBy: string | null;
  reversedBy: string | null;
  /** Until when this person can still undo it; null when they can't. */
  undoUntil: string | null;
  /** Owner can reverse an approved request after the undo window. */
  canReverse: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  phone: string;
  role: RoleName;
  isActive: boolean;
  createdAt: string;
}

/** Today's numbers on the counter dashboard. */
export interface CounterSummary {
  waiting: number;
  stampsToday: number;
  stampsYesterday: number;
  rewardsToday: number;
  newCustomersToday: number;
  customersTotal: number;
  /** Oldest first, today last: approved stamps per local day. */
  week: { date: string; stamps: number }[];
}
