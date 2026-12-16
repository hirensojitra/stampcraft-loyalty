import type { CSSProperties } from "react";
import { SKINS, type SkinId } from "./skins";

/** Picks white or charcoal text for a given hex background (WCAG relative luminance). */
export function readableInk(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#ffffff";
  const n = parseInt(m[1]!, 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  const contrastWhite = 1.05 / (L + 0.05);
  const contrastInk = (L + 0.05) / 0.0607; // #18181B luminance ≈ 0.0107
  return contrastWhite >= contrastInk ? "#ffffff" : "#18181b";
}

export function accentStyle(hex: string): CSSProperties {
  return { ["--accent" as string]: hex, ["--accent-ink" as string]: readableInk(hex) } as CSSProperties;
}

/** Props that put a customer card style on an element: the style, plus the shop colour where the style uses it. */
export function skinProps(skin: SkinId, shopAccent: string): { "data-skin": SkinId; style: CSSProperties } {
  return { "data-skin": skin, style: SKINS[skin].usesShopAccent ? accentStyle(shopAccent) : {} };
}
