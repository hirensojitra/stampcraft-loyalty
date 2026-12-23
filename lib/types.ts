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
  /** Stamp rule: hours between stamps (null = the shop's cooldownHours). */
  waitHours: number | null;
  /** Stamp rule: a bill above this amount (₹) skips the wait. */
  instantAmount: number | null;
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
  /** Staff must type the bill when giving a stamp with a PIN. */
  pinBillRequired: boolean;
  /** One bill stamps one card (ONE) or every ready card (ALL). */
  stampsPerBill: "ONE" | "ALL";
  /** Who may give stamps by mobile number. */
  phoneStampBy: "OWNER" | "OWNER_AND_STAFF";
  /** Owner switch: show real "N customers got this" counts on the card. */
  showSocialProof: boolean;
  cooldownHours: number;
  /** Business category badge, or null. */
  category: { name: string; nameGu: string | null; icon: string | null } | null;
  /** Modules switched on for customers (and allowed by the plan). */
  modules: { stamp: boolean; scratch: boolean; menu: boolean; luckyDraw: boolean };
}

export type WinSourceName = "STAMP_CARD" | "SCRATCH_CARD" | "LUCKY_DRAW";
export type WinStatusName = "PENDING" | "REDEEMED" | "EXPIRED" | "CANCELLED";

/** A reward won from a stamp card or a scratch card. */
export interface WinItem {
  id: string;
  shopId: string;
  source: WinSourceName;
  rewardTitle: string;
  imageUrl: string | null;
  claimCode: string;
  status: WinStatusName;
  wonAt: string;
  expiresAt: string | null;
  redeemedAt: string | null;
}

/** The counter's view of a win: who won it and who handed it over. */
export interface ShopWinItem extends WinItem {
  customer: { id: string; name: string; phone: string };
  redeemedBy: string | null;
  /** Until when this person can undo "Mark as redeemed"; null when they can't. */
  undoUntil: string | null;
}

/** "All winners" on the customer page: first name only. */
export interface PublicWinner {
  id: string;
  firstName: string;
  rewardTitle: string;
  source: WinSourceName;
  wonAt: string;
}

/** An unscratched card waiting for the customer. The prize stays on the server until it is scratched. */
export interface ScratchCardItem {
  id: string;
  reason: "visit" | "bonus";
  createdAt: string;
  /** After this the card can't be scratched; null for old cards with no limit. */
  expiresAt: string | null;
}

export interface ScratchResult {
  id: string;
  isWin: boolean;
  prizeTitle: string | null;
  prizeImageUrl: string | null;
  win: WinItem | null;
}

/** Lucky-draw tickets one stamp gave, per draw (numbers first..last). */
export interface DrawTicketsGiven {
  drawId: string;
  title: string;
  titleGu: string | null;
  first: number;
  last: number;
}

/** A lucky draw as customers see it. The shop's turnover and target are never included. */
export interface PublicLuckyDraw {
  id: string;
  title: string;
  titleGu: string | null;
  startDate: string;
  endDate: string;
  startsAt: string;
  endsAt: string;
  minBill: number;
  perAmount: number | null;
  maxTicketsPerBill: number;
  /** Rank 1 first. */
  prizes: PublicDrawPrize[];
  status: "upcoming" | "running" | "ended" | "drawn";
  /** This customer's ticket numbers, lowest first. */
  myTickets: number[];
  /** Once drawn: top prize first. */
  winners: { prizeId: string; firstName: string; ticketNo: number; mine: boolean }[];
}

export interface PublicDrawPrize {
  id: string;
  rank: number;
  kind: "CASH" | "ITEM";
  amount: number | null;
  title: string | null;
  titleGu: string | null;
  imageUrl: string | null;
  quantity: number;
}

export type DietName = "VEG" | "NONVEG" | "EGG";

export interface PublicMenuItem {
  id: string;
  name: string;
  nameGu: string | null;
  description: string | null;
  price: number | null;
  imageUrl: string | null;
  diet: DietName | null;
  isAvailable: boolean;
  redeemable: boolean;
}

export interface PublicMenuSection {
  id: string;
  name: string;
  nameGu: string | null;
  items: PublicMenuItem[];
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
  /** The menu, when the shop shows it (visible before signing in). */
  menu: PublicMenuSection[];
  /** This customer's rewards, newest first (not cancelled). */
  wins: WinItem[];
  /** Scratch cards waiting to be scratched. */
  scratchCards: ScratchCardItem[];
  /** Lucky draws to show (running, upcoming, or ended in the last week). */
  luckyDraws: PublicLuckyDraw[];
  /** A stamp from the last visit waiting for the customer to pick its card. */
  choice: OpenChoice | null;
  /** Recent winners at this shop, when the shop shows social proof. */
  winners: PublicWinner[];
  /** How customers get scratch cards here, when scratch cards are on. */
  scratchRules: {
    perVisit: boolean;
    milestones: number[];
    limitCount: number;
    limitPeriod: "day" | "week";
    /** Hours to scratch a new card before it expires. */
    expiryHours: number;
    /** Look of the card, an id from lib/scratch-styles.ts. */
    style: string;
  } | null;
}

export interface QueueItem {
  id: string;
  type: RequestType;
  status: RequestStatus;
  createdAt: string;
  expiresAt: string;
  offer: { id: string; title: string; totalStamps: number; instantAmount: number | null };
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
      /** Rewards this stamp won (stamp card milestones). */
      wins?: WinItem[];
      /** Scratch cards this stamp gave. */
      scratchCards?: number;
      /** Lucky-draw tickets this stamp's bill gave. */
      drawTickets?: DrawTicketsGiven[];
      /** Seconds until the next stamp on this offer (0: no wait, e.g. a big bill). */
      waitSeconds?: number;
    }
  | { type: "win.created"; shopId: string; win: WinItem }
  | { type: "win.updated"; shopId: string; win: WinItem }
  /** A counter visit with no stamp yet: the bill only, or the customer picks the card. */
  | { type: "visit.recorded"; shopId: string; visit: VisitInfoEvent }
  /** The visit's card was chosen (by the customer or after 12 hours), or the visit was undone. */
  | { type: "visit.updated"; shopId: string; visitId: string; status: "CHOSEN" | "REVERSED" };

export interface VisitInfoEvent {
  id: string;
  kind: "BILL" | "CHOICE";
  offerIds: string[];
  until: string | null;
  scratchCards: number;
  drawTickets: DrawTicketsGiven[];
}

/** A stamp waiting for the customer to pick its card. */
export interface OpenChoice {
  visitId: string;
  offerIds: string[];
  /** After this the card closest to its reward gets the stamp. */
  until: string;
  billAmount: number | null;
}

/** A request handled at the counter today, for the owner's activity list and undo. */
export interface ActivityItem {
  id: string;
  type: RequestType;
  status: RequestStatus;
  fromCounter: boolean;
  /** How a counter stamp was given: the customer's PIN, or their mobile number (no phone with them). */
  method: "PIN" | "PHONE" | null;
  /** Owner skipped the stamp rules (by number). */
  overridden: boolean;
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
  /** A counter visit (bill only, or the customer picks the card); undo goes to /api/merchant/visits. */
  visit?: { kind: "BILL" | "CHOICE"; choice: "PENDING" | "CUSTOMER" | "AUTO" | "LAPSED" | "CANCELLED" | null; until: string | null } | null;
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
