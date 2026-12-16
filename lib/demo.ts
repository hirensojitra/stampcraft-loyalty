"use client";

// Browser-only demo of StampCraft for "Scoopy Point Ice Cream".
// The customer's phone shows a 4-digit PIN; the counter types it to give a stamp or a reward.
// Everything lives in this browser's localStorage: no server, no database, no OTP.
// Tabs stay in sync through the `storage` event, panes in one tab through listeners.

import { useSyncExternalStore } from "react";
import type { CardState, PublicOffer } from "./types";

export const DEMO_KEY = "stampcraft-demo-v1";
export const DEMO_UNDO_MS = 60_000;
/** A PIN lasts 5 minutes, like the real one. */
export const DEMO_PIN_MS = 300_000;

export const DEMO_SHOP = {
  name: "Scoopy Point Ice Cream",
  nameGu: "સ્કૂપી પોઇન્ટ આઈસ્ક્રીમ",
  tagline: "Every scoop counts",
  taglineGu: "દરેક સ્કૂપ ગણાય છે",
  accent: "#d9467a",
};

export const DEMO_OFFER: PublicOffer = {
  id: "demo-offer",
  title: "Scoopy Stamp Card",
  titleGu: "સ્કૂપી સ્ટેમ્પ કાર્ડ",
  description: "One stamp for every visit. Six stamps and the next scoop is on us.",
  bannerUrl: null,
  totalStamps: 6,
  stampIcon: "icecream",
  waitHours: null,
  instantAmount: null,
  welcomeStamps: 0,
  rewards: [
    { id: "demo-r3", stampsRequired: 3, rewardTitle: "Free extra topping", rewardNote: null, imageUrl: null },
    { id: "demo-r6", stampsRequired: 6, rewardTitle: "Free single scoop", rewardNote: null, imageUrl: null },
  ],
};

const DEMO_OFFER_GU = {
  description: "દરેક મુલાકાતે એક સ્ટેમ્પ. છ સ્ટેમ્પ પછી આગલો સ્કૂપ અમારા તરફથી.",
  rewards: { "demo-r3": "મફત એક્સ્ટ્રા ટોપિંગ", "demo-r6": "મફત સિંગલ સ્કૂપ" } as Record<string, string>,
};

/** The demo offer with its description and rewards in the chosen language. */
export function demoOffer(lang: "en" | "gu"): PublicOffer {
  if (lang !== "gu") return DEMO_OFFER;
  return {
    ...DEMO_OFFER,
    description: DEMO_OFFER_GU.description,
    rewards: DEMO_OFFER.rewards.map((r) => ({ ...r, rewardTitle: DEMO_OFFER_GU.rewards[r.id] ?? r.rewardTitle })),
  };
}

export type DemoStatus = "APPROVED" | "REVERSED";

export interface DemoCustomer {
  id: string;
  name: string;
  phone: string; // masked, display only
  visits: number;
}

export interface DemoRequest {
  id: string;
  customerId: string;
  type: "STAMP" | "REDEEM";
  rewardId: string | null;
  status: DemoStatus;
  createdAt: number;
  handledAt: number | null;
  /** Card before it was given, to undo exactly. */
  before: CardState | null;
}

export interface DemoState {
  v: 2;
  createdAt: number;
  meId: string;
  customers: DemoCustomer[];
  cards: Record<string, CardState>;
  requests: DemoRequest[];
  /** Each customer's current counter PIN. */
  pins: Record<string, { pin: string; expiresAt: number }>;
}

const ME = "me";
const NAMES: Array<[string, string, number]> = [
  ["Priya Patel", "98••• ••214", 2],
  ["Rahul Shah", "97••• ••561", 5],
  ["Kavya Desai", "99••• ••037", 1],
  ["Jay Mehta", "90••• ••488", 4],
  ["Nisha Joshi", "98••• ••902", 3],
  ["Dhruv Trivedi", "70••• ••115", 0],
  ["Aarohi Vyas", "63••• ••740", 5],
  ["Meet Panchal", "88••• ••326", 2],
  ["Riya Solanki", "95••• ••659", 1],
  ["Harsh Parmar", "81••• ••073", 3],
];

const emptyCard = (): CardState => ({ offerId: DEMO_OFFER.id, currentStamps: 0, completedCycles: 0, redeemedRewardIds: [] });
const uid = () => Math.random().toString(36).slice(2, 10);

export function seedDemo(now = Date.now()): DemoState {
  const customers: DemoCustomer[] = [{ id: ME, name: "You (demo)", phone: "Demo", visits: 0 }];
  const cards: Record<string, CardState> = { [ME]: emptyCard() };
  const requests: DemoRequest[] = [];
  NAMES.forEach(([name, phone, stamps], i) => {
    const id = `c${i}`;
    const cycles = i % 3 === 1 ? 1 : 0;
    customers.push({ id, name, phone, visits: stamps + cycles * 6 + (i % 2) });
    cards[id] = {
      offerId: DEMO_OFFER.id,
      currentStamps: stamps,
      completedCycles: cycles,
      redeemedRewardIds: stamps >= 3 && i % 2 === 0 ? ["demo-r3"] : [],
    };
  });
  // A few visits earlier today so the counter history isn't empty.
  [3, 1, 6, 4, 9].forEach((ci, k) => {
    const at = now - (k + 1) * 23 * 60_000;
    requests.push({
      id: uid(),
      customerId: `c${ci}`,
      type: "STAMP",
      rewardId: null,
      status: "APPROVED",
      createdAt: at - 40_000,
      handledAt: at,
      before: null,
    });
  });
  return { v: 2, createdAt: now, meId: ME, customers, cards, requests, pins: {} };
}

// ─── Store ─────────────────────────────────────────────────────────────────

const listeners = new Set<() => void>();
let cache: DemoState | null = null;
let cacheRaw: string | null = null;

function read(): DemoState {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(DEMO_KEY);
  } catch {
    if (cache) return cache;
  }
  if (cache && (raw === cacheRaw || raw === null)) return cache;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed.v === 2) {
        cache = parsed;
        cacheRaw = raw;
        return parsed;
      }
    } catch {
      /* fall through to a fresh demo */
    }
  }
  // First visit (or old data): seed quietly; no listeners run during a render.
  const fresh = seedDemo();
  cache = fresh;
  cacheRaw = JSON.stringify(fresh);
  try {
    window.localStorage.setItem(DEMO_KEY, cacheRaw);
  } catch {
    /* storage blocked: keep working in memory */
  }
  return fresh;
}

function write(state: DemoState) {
  const raw = JSON.stringify(state);
  cache = state;
  cacheRaw = raw;
  try {
    window.localStorage.setItem(DEMO_KEY, raw);
  } catch {
    /* storage full or blocked: keep working in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === DEMO_KEY || e.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const SERVER_SNAPSHOT: DemoState = seedDemo(0);

export function useDemo(): DemoState {
  return useSyncExternalStore(subscribe, read, () => SERVER_SNAPSHOT);
}

function update(fn: (s: DemoState) => DemoState | void) {
  const current = read();
  const draft: DemoState = structuredClone(current);
  const next = fn(draft) ?? draft;
  write(next);
}

// ─── Actions ───────────────────────────────────────────────────────────────

export const cardOf = (s: DemoState, customerId: string): CardState => s.cards[customerId] ?? emptyCard();
export const customerOf = (s: DemoState, id: string) => s.customers.find((c) => c.id === id);

/** The reward a customer could take now, if any (the biggest one first). */
export function readyReward(card: CardState) {
  return [...DEMO_OFFER.rewards]
    .reverse()
    .find((r) => card.currentStamps >= r.stampsRequired && !card.redeemedRewardIds.includes(r.id)) ?? null;
}

/** A PIN is shown while the card can take a stamp or has a reward to give. */
export const pinDue = (s: DemoState, customerId: string) => {
  const card = cardOf(s, customerId);
  return card.currentStamps < DEMO_OFFER.totalStamps || Boolean(readyReward(card));
};

/** The customer's live PIN, or null. */
export function pinOf(s: DemoState, customerId: string, now = Date.now()) {
  const p = s.pins[customerId];
  return p && p.expiresAt > now ? p : null;
}

function newPin(s: DemoState) {
  const taken = new Set(Object.values(s.pins).map((p) => p.pin));
  for (;;) {
    const pin = String(Math.floor(Math.random() * 10_000)).padStart(4, "0");
    if (!taken.has(pin)) return pin;
  }
}

/** Gives the customer a fresh PIN when theirs ran out, or takes it away when nothing is due. */
export function demoEnsurePin(customerId: string) {
  const s = read();
  const due = pinDue(s, customerId);
  const live = pinOf(s, customerId);
  if (due && live) return;
  if (!due && !s.pins[customerId]) return;
  update((d) => {
    if (due) d.pins[customerId] = { pin: newPin(d), expiresAt: Date.now() + DEMO_PIN_MS };
    else delete d.pins[customerId];
  });
}

/** Who has this PIN right now. */
export function demoFindPin(pin: string): string | null {
  const s = read();
  const now = Date.now();
  return Object.entries(s.pins).find(([, p]) => p.pin === pin && p.expiresAt > now)?.[0] ?? null;
}

function give(customerId: string, type: "STAMP" | "REDEEM", rewardId: string | null): string | null {
  let id: string | null = null;
  update((s) => {
    const card = cardOf(s, customerId);
    const reward = DEMO_OFFER.rewards.find((x) => x.id === rewardId);
    if (type === "STAMP" && card.currentStamps >= DEMO_OFFER.totalStamps) return;
    if (type === "REDEEM" && (!reward || card.currentStamps < reward.stampsRequired || card.redeemedRewardIds.includes(reward.id))) return;
    const before = structuredClone(card);
    const customer = customerOf(s, customerId);
    if (type === "STAMP") {
      card.currentStamps += 1;
      if (customer) customer.visits += 1;
    } else if (reward!.stampsRequired >= DEMO_OFFER.totalStamps) {
      card.currentStamps = 0;
      card.completedCycles += 1;
      card.redeemedRewardIds = [];
    } else {
      card.redeemedRewardIds.push(reward!.id);
    }
    s.cards[customerId] = card;
    // A PIN works once: the next visit gets a new one.
    delete s.pins[customerId];
    const now = Date.now();
    id = uid();
    s.requests.push({ id, customerId, type, rewardId, status: "APPROVED", createdAt: now, handledAt: now, before });
  });
  return id;
}

export const demoStamp = (customerId: string) => give(customerId, "STAMP", null);
export const demoGiveReward = (customerId: string, rewardId: string) => give(customerId, "REDEEM", rewardId);

/** Undo within a minute: the card goes back as it was. */
export function demoUndo(requestId: string): boolean {
  let ok = false;
  update((s) => {
    const r = s.requests.find((x) => x.id === requestId);
    if (!r || r.status !== "APPROVED" || !r.handledAt || !r.before) return;
    if (Date.now() - r.handledAt > DEMO_UNDO_MS) return;
    s.cards[r.customerId] = r.before;
    const customer = customerOf(s, r.customerId);
    if (customer && r.type === "STAMP") customer.visits = Math.max(0, customer.visits - 1);
    r.status = "REVERSED";
    ok = true;
  });
  return ok;
}

/** A regular walks in and reads out their PIN, so the counter has something to do. */
export function demoWalkIn(): { name: string; pin: string } | null {
  const s = read();
  const free = s.customers.filter((c) => c.id !== ME && pinDue(s, c.id));
  if (free.length === 0) return null;
  const c = free[Math.floor(Math.random() * free.length)];
  demoEnsurePin(c.id);
  const p = pinOf(read(), c.id);
  return p ? { name: c.name, pin: p.pin } : null;
}

export function demoReset() {
  write(seedDemo());
}
