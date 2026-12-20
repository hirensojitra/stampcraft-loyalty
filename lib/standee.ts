/**
 * QR standee designs and sizes. Every shop can print the Classic design in A5 or A4,
 * because printing the standee is how a shop gets its first customers. The other designs
 * and sizes come with the plan's "Premium standees" feature.
 */

/** The simple designs (Classic is the free one). */
export const BASIC_DESIGNS = ["classic", "bold", "minimal", "festive", "night"] as const;
export type BasicDesign = (typeof BASIC_DESIGNS)[number];

export type PromoLayout = "hero" | "showcase" | "slash" | "seal" | "ribbon";
export type PromoIllustration = "gift" | "bag" | "cup" | "diya";

/** Bold retail promo palettes: two sunburst rays, a dark anchor, a bright highlight and the seal colours. */
export interface PromoPalette {
  burstA: string;
  burstB: string;
  anchor: string;
  gold: string;
  sealFill: string;
  sealRing: string;
  sealBorder: string;
  ground: string;
}

const pal = (burstA: string, burstB: string, anchor: string, gold: string, sealFill: string, sealRing: string, sealBorder: string, ground = "#D6E9EE"): PromoPalette => ({
  burstA, burstB, anchor, gold, sealFill, sealRing, sealBorder, ground,
});

/**
 * Promo designs: flat, high-energy retail posters (sunbursts, slanted blocks, wavy seals,
 * tall condensed type). Each one is a layout with its own colour set. "brand" uses the
 * shop's own colour, so it has no fixed palette.
 */
export const PROMO_DESIGNS = {
  "promo-friday": { layout: "hero", palette: pal("#FF2A00", "#C91800", "#2E3438", "#FFC400", "#6C818B", "#586B74", "#353D42"), en: "Mega Sale", gu: "મેગા સેલ" },
  "promo-food": { layout: "hero", palette: pal("#FFC107", "#FFA000", "#3E2723", "#D32F2F", "#6D4C41", "#5D4037", "#3E2723"), en: "Food Fest", gu: "ફૂડ ફેસ્ટ" },
  "promo-brand": { layout: "hero", palette: null, en: "Brand Burst", gu: "બ્રાન્ડ બર્સ્ટ" },
  "promo-royal": { layout: "hero", palette: pal("#6A1B9A", "#4A148C", "#1A1030", "#FFC947", "#8E5BB5", "#7A4AA0", "#2E1A45"), en: "Royal Purple", gu: "રોયલ જાંબલી" },
  "promo-summer": { layout: "showcase", illustration: "bag", palette: pal("#FF6B00", "#E04800", "#004E64", "#FFE600", "#00A5CF", "#0089AD", "#003A4B"), en: "Summer Splash", gu: "ઉનાળો" },
  "promo-chai": { layout: "showcase", illustration: "cup", palette: pal("#A0522D", "#7B3F22", "#2B1B12", "#F5D7A1", "#8C6B4F", "#765840", "#3A2618", "#EADCC8"), en: "Chai Café", gu: "ચા કાફે" },
  "promo-diwali": { layout: "showcase", illustration: "diya", palette: pal("#8E0E00", "#520500", "#1F1621", "#FFD700", "#B85D19", "#9C4C12", "#3A1B0A", "#F3E1C0"), en: "Diwali Gold", gu: "દિવાળી ગોલ્ડ" },
  "promo-beauty": { layout: "showcase", illustration: "gift", palette: pal("#FF1E6E", "#C20A4C", "#2D1B2E", "#FFD166", "#8E4A6B", "#7A3C5B", "#3A1E30", "#F6DDE6"), en: "Beauty Blush", gu: "બ્યુટી બ્લશ" },
  "promo-cyber": { layout: "slash", palette: pal("#0066FF", "#0041A8", "#121826", "#00F0FF", "#3B4D71", "#2F3F60", "#121826"), en: "Cyber Tech", gu: "સાયબર ટેક" },
  "promo-noir": { layout: "slash", palette: pal("#3A3A3A", "#1E1E1E", "#0D0D0D", "#D4AF37", "#5C5C5C", "#4A4A4A", "#1A1A1A"), en: "Luxury Noir", gu: "લક્ઝરી નોઇર" },
  "promo-ocean": { layout: "slash", palette: pal("#0288D1", "#01579B", "#0B2733", "#FFD54F", "#4FA3C7", "#3D8DB0", "#0B2733"), en: "Ocean Wave", gu: "દરિયાઈ મોજાં" },
  "promo-sunset": { layout: "slash", palette: pal("#FF7A45", "#F2552C", "#3B1F2B", "#FFD23F", "#B5654B", "#9C523C", "#3B1F2B"), en: "Sunset Sale", gu: "સનસેટ સેલ" },
  "promo-mint": { layout: "seal", palette: pal("#16A085", "#0E7C66", "#123B35", "#FFE45C", "#4DB6A0", "#3A9C87", "#123B35"), en: "Mint Seal", gu: "મિન્ટ સીલ" },
  "promo-eco": { layout: "seal", palette: pal("#2E7D32", "#1B5E20", "#263238", "#C6FF00", "#558B2F", "#467526", "#1B2A10"), en: "Fresh Organic", gu: "તાજું ઓર્ગેનિક" },
  "promo-navratri": { layout: "seal", palette: pal("#E91E63", "#C2185B", "#311B3F", "#FFC107", "#7B3FA0", "#69338A", "#311B3F"), en: "Navratri Garba", gu: "નવરાત્રિ ગરબા" },
  "promo-neon": { layout: "seal", palette: pal("#1F2937", "#111827", "#000000", "#39FF14", "#374151", "#2B3440", "#0B0F14"), en: "Neon Night", gu: "નિયોન નાઇટ" },
  "promo-kite": { layout: "ribbon", palette: pal("#29B6F6", "#0288D1", "#0D2A4A", "#FFEB3B", "#5C9BD1", "#4A86BC", "#0D2A4A"), en: "Kite Festival", gu: "પતંગ ઉત્સવ" },
  "promo-mango": { layout: "ribbon", palette: pal("#FFB300", "#FF8F00", "#2E4A1F", "#7CB342", "#558B2F", "#467526", "#2E4A1F"), en: "Mango Season", gu: "કેરીની મોસમ" },
  "promo-monsoon": { layout: "ribbon", palette: pal("#00897B", "#00695C", "#1C2A30", "#FFCA28", "#4E7D82", "#3F6A6E", "#1C2A30"), en: "Monsoon", gu: "ચોમાસું" },
  "promo-rose": { layout: "ribbon", palette: pal("#E8B4B8", "#D49A9F", "#3B2A2E", "#B76E79", "#C98C93", "#B5787F", "#3B2A2E"), en: "Rose Gold", gu: "રોઝ ગોલ્ડ" },
} as const satisfies Record<string, { layout: PromoLayout; palette: PromoPalette | null; illustration?: PromoIllustration; en: string; gu: string }>;

export type PromoDesign = keyof typeof PROMO_DESIGNS;
export const PROMO_DESIGN_IDS = Object.keys(PROMO_DESIGNS) as PromoDesign[];

export const STANDEE_DESIGNS = [...BASIC_DESIGNS, ...PROMO_DESIGN_IDS] as const;
export type StandeeDesign = BasicDesign | PromoDesign;

export const isPromoDesign = (d: StandeeDesign): d is PromoDesign => d in PROMO_DESIGNS;

export const STANDEE_SIZES = ["A6", "A5", "A4", "A3", "SQUARE", "STICKER"] as const;
export type StandeeSize = (typeof STANDEE_SIZES)[number];

export const FREE_DESIGNS: readonly StandeeDesign[] = ["classic"];
export const FREE_SIZES: readonly StandeeSize[] = ["A5", "A4"];

export function standeeLocked(pro: boolean, design: StandeeDesign, size: StandeeSize) {
  return !pro && (!FREE_DESIGNS.includes(design) || !FREE_SIZES.includes(size));
}

/** Canvas pixels at 200 dpi, and PDF points (1/72 inch). */
export const STANDEE_PAPER: Record<StandeeSize, { w: number; h: number; ptW: number; ptH: number; square: boolean }> = {
  A6: { w: 827, h: 1166, ptW: 297.64, ptH: 419.53, square: false },
  A5: { w: 1166, h: 1654, ptW: 419.53, ptH: 595.28, square: false },
  A4: { w: 1654, h: 2339, ptW: 595.28, ptH: 841.89, square: false },
  A3: { w: 2339, h: 3307, ptW: 841.89, ptH: 1190.55, square: false },
  /** For WhatsApp status and Instagram posts. */
  SQUARE: { w: 1080, h: 1080, ptW: 540, ptH: 540, square: true },
  /** A 10 cm square sticker for the counter, door or billing machine. */
  STICKER: { w: 788, h: 788, ptW: 283.46, ptH: 283.46, square: true },
};
