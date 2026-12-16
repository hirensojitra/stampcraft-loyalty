/**
 * Customer card styles ("skins"). The look lives in app/skins.css under [data-skin="…"];
 * this file holds what the server and the dashboards need to know about each one.
 *
 * Classic is the original StampCraft look and is always available. The other five are
 * unlocked per shop by the super admin (as part of a plan, or on request).
 */

export const SKIN_IDS = ["classic", "midnight", "paper", "arcade", "riso", "grove"] as const;
export type SkinId = (typeof SKIN_IDS)[number];

export const DEFAULT_SKIN: SkinId = "classic";

export interface SkinMeta {
  id: SkinId;
  name: string;
  nameGu: string;
  blurb: string;
  blurbGu: string;
  /** Page background, card, accent and second accent: used for swatches. */
  swatch: [string, string, string, string];
  /** Browser bar colour on phones. */
  chrome: string;
  /** Classic follows the shop's own brand colour; the others bring their own palette. */
  usesShopAccent: boolean;
}

export const SKINS: Record<SkinId, SkinMeta> = {
  classic: {
    id: "classic",
    name: "Classic",
    nameGu: "ક્લાસિક",
    blurb: "Clean white ticket in your own brand colour.",
    blurbGu: "તમારા બ્રાન્ડ રંગમાં સ્વચ્છ સફેદ ટિકિટ.",
    swatch: ["#faf8f2", "#ffffff", "#c84b31", "#18181b"],
    chrome: "#faf8f2",
    usesShopAccent: true,
  },
  midnight: {
    id: "midnight",
    name: "Midnight",
    nameGu: "મિડનાઇટ",
    blurb: "Low light, glassy card, a soft pink glow.",
    blurbGu: "ઝાંખો પ્રકાશ, કાચ જેવું કાર્ડ, ગુલાબી ચમક.",
    swatch: ["#121019", "#24202f", "#ff80b5", "#a898ff"],
    chrome: "#121019",
    usesShopAccent: false,
  },
  paper: {
    id: "paper",
    name: "Paper",
    nameGu: "પેપર",
    blurb: "Cream stock, ink lines and a red pencil.",
    blurbGu: "ક્રીમ કાગળ, શાહીની રેખાઓ અને લાલ પેન્સિલ.",
    swatch: ["#efe7d7", "#faf6ee", "#d6452a", "#23467d"],
    chrome: "#efe7d7",
    usesShopAccent: false,
  },
  arcade: {
    id: "arcade",
    name: "Arcade",
    nameGu: "આર્કેડ",
    blurb: "Insert coin. Bevelled blocks and scanlines.",
    blurbGu: "8-બિટ ગેમ જેવું: બ્લોક બટન અને સ્કેનલાઇન.",
    swatch: ["#17133b", "#2c256b", "#ffd23f", "#3be6b8"],
    chrome: "#17133b",
    usesShopAccent: false,
  },
  riso: {
    id: "riso",
    name: "Riso",
    nameGu: "રીસો",
    blurb: "Two inks, slightly off register, halftone dots.",
    blurbGu: "બે શાહી, થોડું ખસેલું છાપકામ, હાફટોન ટપકાં.",
    swatch: ["#f4eee3", "#fbf7ef", "#1d3f9e", "#ff4fa3"],
    chrome: "#f4eee3",
    usesShopAccent: false,
  },
  grove: {
    id: "grove",
    name: "Grove",
    nameGu: "ગ્રોવ",
    blurb: "Clay and moss, soft pebble shapes.",
    blurbGu: "માટી અને શેવાળ, નરમ કાંકરા જેવા આકાર.",
    swatch: ["#e2e5d5", "#f4f2e8", "#bd5a2c", "#6a8838"],
    chrome: "#e2e5d5",
    usesShopAccent: false,
  },
};

export const SKIN_LIST: SkinMeta[] = SKIN_IDS.map((id) => SKINS[id]);

export function isSkinId(value: unknown): value is SkinId {
  return typeof value === "string" && (SKIN_IDS as readonly string[]).includes(value);
}

/** Known ids only, in catalogue order, always including Classic. */
export function normalizeAllowedSkins(list: readonly unknown[] | null | undefined): SkinId[] {
  const set = new Set<SkinId>([DEFAULT_SKIN]);
  for (const v of list ?? []) if (isSkinId(v)) set.add(v);
  return SKIN_IDS.filter((id) => set.has(id));
}

/** The style customers actually see: the chosen one if it is still unlocked, otherwise Classic. */
export function effectiveSkin(chosen: unknown, allowed: readonly unknown[] | null | undefined): SkinId {
  return isSkinId(chosen) && normalizeAllowedSkins(allowed).includes(chosen) ? chosen : DEFAULT_SKIN;
}
