// Types shared by server and client code. Keep free of server-only imports.

export type RequestStatus = "PENDING" | "APPROVED" | "DECLINED" | "EXPIRED";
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
}

export interface PublicOffer {
  id: string;
  title: string;
  titleGu: string | null;
  description: string | null;
  bannerUrl: string | null;
  totalStamps: number;
  stampIcon: string;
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
  geofenceMeters: number | null;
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
  | { type: "request.created"; request: QueueItem }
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

export interface StaffMember {
  id: string;
  name: string;
  phone: string;
  role: RoleName;
  isActive: boolean;
  createdAt: string;
}
