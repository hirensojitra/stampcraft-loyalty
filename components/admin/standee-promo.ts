import { readableInk } from "@/lib/color";
import { PROMO_DESIGNS, type PromoDesign, type PromoIllustration, type PromoPalette } from "@/lib/standee";
import { contrast, fitFont, qr, rgba, shade } from "./standee-kit";
import type { StandeeContent } from "./standee-draw";

/**
 * Promo standees: flat retail posters with sunbursts, slanted blocks, wavy seals and tall
 * condensed type. Portrait pages are drawn on a 1166 × 1654 grid (A5 at 200 dpi) and the
 * square ones on 1080 × 1080; the canvas is scaled to the real size first.
 */

const TAU = Math.PI * 2;
/** Canvas pixels per layout unit, so QR codes are made at full print resolution. */
let RES = 1;
const sharpQr = (url: string, size: number) => qr(url, size * RES);
const W = 1166;
const H = 1654;

const HOOK_EN = "SCAN & WIN";
const HOOK_GU = "સ્કેન કરો, ઇનામ જીતો";
const PILL_EN = "COLLECT STAMPS • WIN REWARDS";
const INSTR_GU = "સ્કેન કરો અને સ્ટેમ્પ મેળવો";
const INSTR_EN = "Scan to collect your loyalty stamp";
const STEPS: [string, string][] = [
  ["QR સ્કેન કરો", "Scan the QR"],
  ["WhatsApp પર વેરિફાય", "Verify once"],
  ["સ્ટેમ્પ મેળવો", "Collect stamps"],
];
const SEALS: [string, string][] = [
  ["FREE", "મફત"],
  ["WIN", "જીતો"],
  ["GIFT", "ભેટ"],
];

interface Fonts {
  gu: string;
  latin: string;
  display: string;
}

interface Colors extends PromoPalette {
  onBurst: string;
  /** Outline drawn around text on the sunburst, in the opposite tone to onBurst. */
  halo: string;
  /** The highlight colour for text on the dark anchor, or white when the highlight is too dim there. */
  goldOnAnchor: string;
  onGold: string;
  onSeal: string;
  text: string;
  muted: string;
}

function colors(design: PromoDesign, accent: string): Colors {
  const p: PromoPalette =
    PROMO_DESIGNS[design].palette ?? {
      burstA: accent,
      burstB: shade(accent, -0.2),
      anchor: "#22272A",
      gold: "#FFC400",
      sealFill: shade(accent, -0.35),
      sealRing: shade(accent, -0.45),
      sealBorder: "#22272A",
      ground: "#D6E9EE",
    };
  const ink = (bg: string) => (readableInk(bg) === "#ffffff" ? "#FFFFFF" : p.anchor);
  // Text on the sunburst crosses both ray colours, so pick the ink that reads best on the worse of the two.
  const worst = (fg: string) => Math.min(contrast(fg, p.burstA), contrast(fg, p.burstB));
  const onBurst = worst("#FFFFFF") >= worst(p.anchor) ? "#FFFFFF" : p.anchor;
  const halo = onBurst === "#FFFFFF" ? rgba(shade(p.anchor, -0.2), 0.92) : "rgba(255,255,255,0.92)";
  const goldOnAnchor = contrast(p.gold, p.anchor) >= 4.5 ? p.gold : "#FFFFFF";
  return { ...p, onBurst, halo, goldOnAnchor, onGold: ink(p.gold), onSeal: ink(p.sealFill), text: "#3D4347", muted: "#6B7176" };
}

/* ---------- primitives ---------- */

function sunburst(ctx: CanvasRenderingContext2D, w: number, h: number, cx: number, cy: number, rays: number, a: string, b: string) {
  const R = Math.hypot(w, h) * 1.2;
  const step = TAU / rays;
  for (let i = 0; i < rays; i++) {
    ctx.fillStyle = i % 2 ? b : a;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + R * Math.cos(i * step), cy + R * Math.sin(i * step));
    ctx.lineTo(cx + R * Math.cos((i + 1) * step), cy + R * Math.sin((i + 1) * step));
    ctx.closePath();
    ctx.fill();
  }
}

function stripes(ctx: CanvasRenderingContext2D, w: number, h: number, a: string, b: string, band: number) {
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((-35 * Math.PI) / 180);
  ctx.fillStyle = b;
  const reach = Math.hypot(w, h);
  for (let x = -reach; x < reach; x += band * 2) ctx.fillRect(x, -reach, band, reach * 2);
  ctx.restore();
}

function poly(ctx: CanvasRenderingContext2D, pts: [number, number][]) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function shadowed(ctx: CanvasRenderingContext2D, fn: () => void, blur = 18, y = 8, alpha = 0.22) {
  ctx.save();
  ctx.shadowColor = `rgba(0, 0, 0, ${alpha})`;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = y;
  fn();
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** A soft wavy wax seal, not a spiky star. */
function scallop(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, amp: number, lobes: number) {
  ctx.beginPath();
  for (let i = 0; i <= 240; i++) {
    const t = (i / 240) * TAU;
    const rr = r + amp * Math.sin(lobes * t);
    const x = cx + rr * Math.cos(t);
    const y = cy + rr * Math.sin(t);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

function seal(ctx: CanvasRenderingContext2D, c: Colors, f: Fonts, cx: number, cy: number, r: number, label: string, sub?: string) {
  shadowed(ctx, () => {
    ctx.fillStyle = c.sealBorder;
    scallop(ctx, cx, cy, r, r * 0.065, 11);
    ctx.fill();
  });
  ctx.fillStyle = c.sealRing;
  scallop(ctx, cx, cy, r * 0.86, r * 0.05, 11);
  ctx.fill();
  ctx.fillStyle = c.sealFill;
  scallop(ctx, cx, cy, r * 0.78, r * 0.045, 11);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = c.onSeal;
  fitFont(ctx, label, 400, r * (sub ? 0.62 : 0.8), f.display, r * 1.3);
  ctx.fillText(label, cx, cy + (sub ? r * 0.12 : r * 0.28));
  if (sub) {
    fitFont(ctx, sub, 700, r * 0.32, f.gu, r * 1.2);
    ctx.fillText(sub, cx, cy + r * 0.5);
  }
}

function pentagon(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h * 0.76);
  ctx.lineTo(x + w / 2, y + h);
  ctx.lineTo(x, y + h * 0.76);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  o: { size: number; family: string; weight?: number; color: string; max: number; align?: CanvasTextAlign; hard?: string; outline?: string },
) {
  ctx.textAlign = o.align ?? "center";
  fitFont(ctx, value, o.weight ?? 400, o.size, o.family, o.max);
  if (o.outline) {
    ctx.save();
    ctx.strokeStyle = o.outline;
    ctx.lineWidth = Math.max(3, o.size * 0.16);
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.strokeText(value, x, y);
    ctx.restore();
  }
  if (o.hard) {
    ctx.fillStyle = o.hard;
    ctx.fillText(value, x, y + o.size * 0.05);
  }
  ctx.fillStyle = o.color;
  ctx.fillText(value, x, y);
}

/** White card with the QR, and the instruction under it when there is room. */
async function qrCard(ctx: CanvasRenderingContext2D, c: Colors, f: Fonts, url: string, x: number, y: number, w: number, qrSize: number, withText: boolean) {
  const h = qrSize + (w - qrSize) + (withText ? 130 : 0);
  shadowed(ctx, () => roundRect(ctx, x, y, w, h, 28, "#FFFFFF"), 24, 10, 0.25);
  const qx = x + (w - qrSize) / 2;
  const qy = y + (w - qrSize) / 2;
  ctx.drawImage(await sharpQr(url, qrSize), qx, qy, qrSize, qrSize);
  if (withText) {
    text(ctx, INSTR_GU, x + w / 2, qy + qrSize + 62, { size: 44, family: f.gu, weight: 700, color: c.anchor, max: w - 50 });
    text(ctx, INSTR_EN, x + w / 2, qy + qrSize + 102, { size: 25, family: f.latin, weight: 500, color: c.muted, max: w - 50 });
  }
  return y + h;
}

function names(ctx: CanvasRenderingContext2D, o: StandeeContent, f: Fonts, y: number, max: number, gu: string, en: string, big = 84, outline?: string) {
  if (o.nameGu) {
    text(ctx, o.nameGu, W / 2, y, { size: big, family: f.gu, weight: 700, color: gu, max, outline });
    text(ctx, o.name.toUpperCase(), W / 2, y + big * 0.82, { size: big * 0.66, family: f.display, color: en, max, outline });
  } else {
    text(ctx, o.name.toUpperCase(), W / 2, y + big * 0.3, { size: big * 1.25, family: f.display, color: gu, max, outline });
  }
}

function footer(ctx: CanvasRenderingContext2D, url: string, f: Fonts, color: string, y = 1626, outline?: string) {
  text(ctx, url.replace(/^https?:\/\//, ""), W / 2, y, { size: 22, family: f.latin, color, max: W - 160, outline });
}

/* ---------- illustrations (flat vector) ---------- */

function illustration(ctx: CanvasRenderingContext2D, kind: PromoIllustration, c: Colors, cx: number, cy: number, S: number) {
  // ground pill
  roundRect(ctx, cx - S * 0.45, cy + S * 0.42, S * 0.9, S * 0.06, S * 0.03, c.ground);
  ctx.save();
  if (kind === "gift") {
    roundRect(ctx, cx - S * 0.36, cy - S * 0.08, S * 0.72, S * 0.5, S * 0.03, c.burstA);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(cx - S * 0.36, cy + S * 0.17, S * 0.72, S * 0.25);
    roundRect(ctx, cx - S * 0.42, cy - S * 0.22, S * 0.84, S * 0.16, S * 0.03, c.burstB);
    ctx.fillStyle = c.anchor;
    ctx.fillRect(cx - S * 0.05, cy - S * 0.22, S * 0.1, S * 0.64);
    ctx.lineWidth = S * 0.045;
    ctx.strokeStyle = c.anchor;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + dir * S * 0.13, cy - S * 0.3, S * 0.13, S * 0.07, dir * -0.45, 0, TAU);
      ctx.stroke();
    }
    // tag
    ctx.strokeStyle = c.anchor;
    ctx.lineWidth = S * 0.012;
    ctx.beginPath();
    ctx.moveTo(cx + S * 0.36, cy - S * 0.02);
    ctx.lineTo(cx + S * 0.46, cy + S * 0.1);
    ctx.stroke();
    ctx.translate(cx + S * 0.5, cy + S * 0.18);
    ctx.rotate(0.35);
    roundRect(ctx, -S * 0.09, -S * 0.08, S * 0.18, S * 0.2, S * 0.03, c.gold);
    ctx.fillStyle = c.onGold;
    ctx.textAlign = "center";
    ctx.font = `700 ${S * 0.12}px sans-serif`;
    ctx.fillText("%", 0, S * 0.07);
  } else if (kind === "bag") {
    ctx.strokeStyle = c.anchor;
    ctx.lineWidth = S * 0.04;
    ctx.beginPath();
    ctx.arc(cx, cy - S * 0.12, S * 0.16, Math.PI, 0);
    ctx.stroke();
    poly(ctx, [
      [cx - S * 0.34, cy - S * 0.12],
      [cx + S * 0.34, cy - S * 0.12],
      [cx + S * 0.4, cy + S * 0.42],
      [cx - S * 0.4, cy + S * 0.42],
    ]);
    ctx.fillStyle = c.burstA;
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(cx - S * 0.37, cy + S * 0.15, S * 0.74, S * 0.27);
    ctx.fillStyle = c.burstB;
    ctx.fillRect(cx - S * 0.345, cy - S * 0.12, S * 0.69, S * 0.08);
    roundRect(ctx, cx - S * 0.14, cy + S * 0.02, S * 0.28, S * 0.2, S * 0.03, c.gold);
    ctx.fillStyle = c.onGold;
    ctx.textAlign = "center";
    ctx.font = `700 ${S * 0.13}px sans-serif`;
    ctx.fillText("%", cx, cy + S * 0.17);
  } else if (kind === "cup") {
    roundRect(ctx, cx - S * 0.42, cy + S * 0.34, S * 0.84, S * 0.08, S * 0.04, c.anchor);
    poly(ctx, [
      [cx - S * 0.3, cy - S * 0.1],
      [cx + S * 0.3, cy - S * 0.1],
      [cx + S * 0.22, cy + S * 0.34],
      [cx - S * 0.22, cy + S * 0.34],
    ]);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = c.anchor;
    ctx.lineWidth = S * 0.025;
    ctx.stroke();
    ctx.fillStyle = c.burstA;
    ctx.fillRect(cx - S * 0.27, cy + S * 0.03, S * 0.54, S * 0.14);
    ctx.strokeStyle = c.anchor;
    ctx.lineWidth = S * 0.04;
    ctx.beginPath();
    ctx.arc(cx + S * 0.31, cy + S * 0.08, S * 0.1, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.strokeStyle = c.anchor;
    ctx.lineWidth = S * 0.025;
    ctx.lineCap = "round";
    for (const dx of [-0.12, 0, 0.12]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * S, cy - S * 0.16);
      ctx.bezierCurveTo(cx + (dx - 0.06) * S, cy - S * 0.24, cx + (dx + 0.06) * S, cy - S * 0.3, cx + dx * S, cy - S * 0.38);
      ctx.stroke();
    }
  } else {
    // diya: bowl, rim and flame
    ctx.fillStyle = c.burstB;
    ctx.beginPath();
    ctx.ellipse(cx, cy + S * 0.12, S * 0.42, S * 0.26, 0, 0, Math.PI);
    ctx.fill();
    roundRect(ctx, cx - S * 0.44, cy + S * 0.06, S * 0.88, S * 0.08, S * 0.04, c.gold);
    ctx.fillStyle = c.gold;
    ctx.beginPath();
    ctx.moveTo(cx, cy - S * 0.38);
    ctx.bezierCurveTo(cx + S * 0.16, cy - S * 0.14, cx + S * 0.1, cy + S * 0.04, cx, cy + S * 0.04);
    ctx.bezierCurveTo(cx - S * 0.1, cy + S * 0.04, cx - S * 0.16, cy - S * 0.14, cx, cy - S * 0.38);
    ctx.fill();
    ctx.fillStyle = "#FF8F00";
    ctx.beginPath();
    ctx.ellipse(cx, cy - S * 0.06, S * 0.045, S * 0.09, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- portrait layouts ---------- */

async function hero(ctx: CanvasRenderingContext2D, c: Colors, f: Fonts, o: StandeeContent) {
  sunburst(ctx, W, H, W / 2, 700, 20, c.burstA, c.burstB);

  shadowed(ctx, () => {
    ctx.fillStyle = c.gold;
    pentagon(ctx, 283, 36, 600, 250, 18);
    ctx.fill();
  });
  text(ctx, HOOK_EN, W / 2, 152, { size: 120, family: f.display, color: c.onGold, max: 520 });
  text(ctx, HOOK_GU, W / 2, 206, { size: 40, family: f.gu, weight: 700, color: c.onGold, max: 500 });

  // Slanted dark block with a white sticker edge peeking out
  const top = 320;
  const bot = 610;
  const d = 200;
  poly(ctx, [
    [18, top + 18],
    [W + 18, top + d + 18],
    [W + 18, bot + d + 18],
    [18, bot + 18],
  ]);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  shadowed(ctx, () => {
    poly(ctx, [
      [0, top],
      [W, top + d],
      [W, bot + d],
      [0, bot],
    ]);
    ctx.fillStyle = c.anchor;
    ctx.fill();
  });
  names(ctx, o, f, 560, 900, "#FFFFFF", c.goldOnAnchor);

  await qrCard(ctx, c, f, o.url, 318, 770, 530, 440, true);
  seal(ctx, c, f, 872, 790, 92, ...SEALS[0]);

  // Info card with the three steps
  shadowed(ctx, () => roundRect(ctx, 90, 1430, 986, 160, 20, "#FFFFFF"), 14, 6, 0.18);
  STEPS.forEach(([gu, en], i) => {
    const x = 90 + i * 328;
    ctx.fillStyle = c.gold;
    ctx.beginPath();
    ctx.arc(x + 56, 1508, 30, 0, TAU);
    ctx.fill();
    text(ctx, String(i + 1), x + 56, 1522, { size: 40, family: f.display, color: c.onGold, max: 50 });
    text(ctx, gu, x + 100, 1500, { size: 32, family: f.gu, weight: 700, color: c.anchor, max: 215, align: "left" });
    text(ctx, en, x + 100, 1536, { size: 22, family: f.latin, weight: 500, color: c.muted, max: 215, align: "left" });
  });
  footer(ctx, o.url, f, c.onBurst, 1628, c.halo);
}

async function showcase(ctx: CanvasRenderingContext2D, c: Colors, f: Fonts, o: StandeeContent, kind: PromoIllustration) {
  sunburst(ctx, W, H, W / 2, 496, 24, c.burstA, c.burstB);

  shadowed(ctx, () => roundRect(ctx, 117, 50, 932, 110, 22, c.gold));
  text(ctx, PILL_EN, W / 2, 128, { size: 66, family: f.display, color: c.onGold, max: 860 });
  names(ctx, o, f, 262, 1000, c.onBurst, c.onBurst, 72, c.halo);

  // Dark L-frame on the left and bottom, holding a white sheet with a slanted top
  ctx.fillStyle = c.anchor;
  ctx.fillRect(0, 400, 80, H - 400);
  ctx.fillRect(0, 1560, W, H - 1560);
  ctx.beginPath();
  ctx.moveTo(80, 1560);
  ctx.lineTo(80, 446);
  ctx.quadraticCurveTo(80, 400, 126, 408);
  ctx.lineTo(W, 590);
  ctx.lineTo(W, 1560);
  ctx.closePath();
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  await qrCard(ctx, c, f, o.url, 393, 640, 460, 400, true);

  illustration(ctx, kind, c, 260, 1360, 250);
  STEPS.forEach(([gu, en], i) => {
    const y = 1290 + i * 88;
    ctx.fillStyle = c.burstA;
    ctx.beginPath();
    ctx.arc(482, y - 12, 24, 0, TAU);
    ctx.fill();
    text(ctx, String(i + 1), 482, y, { size: 32, family: f.display, color: c.onBurst, max: 40 });
    text(ctx, gu, 524, y - 6, { size: 34, family: f.gu, weight: 700, color: c.anchor, max: 400, align: "left" });
    text(ctx, en, 524, y + 26, { size: 22, family: f.latin, weight: 500, color: c.muted, max: 400, align: "left" });
  });

  seal(ctx, c, f, 205, 560, 105, ...SEALS[0]);
  seal(ctx, c, f, 1050, 650, 82, ...SEALS[1]);
  seal(ctx, c, f, 1000, 1528, 64, ...SEALS[2]);
  footer(ctx, o.url, f, "#FFFFFF", 1620);
}

async function slash(ctx: CanvasRenderingContext2D, c: Colors, f: Fonts, o: StandeeContent) {
  ctx.fillStyle = "#F6F6F4";
  ctx.fillRect(0, 0, W, H);
  const split: [number, number][] = [
    [0, 0],
    [W, 0],
    [W, 760],
    [0, 540],
  ];
  ctx.save();
  poly(ctx, split);
  ctx.clip();
  sunburst(ctx, W, H, W / 2, 300, 24, c.burstA, c.burstB);
  ctx.restore();
  poly(ctx, [
    [0, 540],
    [W, 760],
    [W, 800],
    [0, 580],
  ]);
  ctx.fillStyle = c.gold;
  ctx.fill();
  poly(ctx, [
    [0, 580],
    [W, 800],
    [W, 814],
    [0, 594],
  ]);
  ctx.fillStyle = c.anchor;
  ctx.fill();

  roundRect(ctx, 383, 46, 400, 64, 32, c.anchor);
  text(ctx, HOOK_GU, W / 2, 90, { size: 30, family: f.gu, weight: 700, color: "#FFFFFF", max: 360 });
  text(ctx, HOOK_EN, W / 2, 272, { size: 172, family: f.display, color: c.onBurst, max: 1000, hard: "rgba(0,0,0,0.28)", outline: c.halo });
  if (o.nameGu) {
    text(ctx, o.nameGu, W / 2, 362, { size: 62, family: f.gu, weight: 700, color: c.onBurst, max: 980, outline: c.halo });
    text(ctx, o.name.toUpperCase(), W / 2, 418, { size: 40, family: f.display, color: c.onBurst, max: 980, outline: c.halo });
  } else {
    text(ctx, o.name.toUpperCase(), W / 2, 380, { size: 70, family: f.display, color: c.onBurst, max: 980, outline: c.halo });
  }

  await qrCard(ctx, c, f, o.url, 333, 476, 500, 420, true);
  seal(ctx, c, f, 905, 500, 90, ...SEALS[0]);

  STEPS.forEach(([gu, en], i) => {
    const y = 1190 + i * 108;
    ctx.fillStyle = c.burstA;
    ctx.beginPath();
    ctx.arc(250, y - 12, 30, 0, TAU);
    ctx.fill();
    text(ctx, String(i + 1), 250, y + 2, { size: 40, family: f.display, color: c.onBurst, max: 50 });
    text(ctx, gu, 302, y - 4, { size: 40, family: f.gu, weight: 700, color: c.anchor, max: 640, align: "left" });
    text(ctx, en, 302, y + 32, { size: 25, family: f.latin, weight: 500, color: c.muted, max: 640, align: "left" });
  });
  ctx.fillStyle = c.anchor;
  ctx.fillRect(0, 1550, W, H - 1550);
  footer(ctx, o.url, f, "#FFFFFF", 1612);
}

async function sealLayout(ctx: CanvasRenderingContext2D, c: Colors, f: Fonts, o: StandeeContent) {
  stripes(ctx, W, H, c.burstA, c.burstB, 70);

  // Ribbon banner with folded ends
  for (const dir of [-1, 1]) {
    const x0 = dir < 0 ? 40 : W - 40;
    const x1 = dir < 0 ? 150 : W - 150;
    poly(ctx, [
      [x0, 112],
      [x1, 112],
      [x1, 300],
      [x0, 300],
      [x0 - dir * 45, 206],
    ]);
    ctx.fillStyle = shade(c.anchor, 0.18);
    ctx.fill();
  }
  shadowed(ctx, () => roundRect(ctx, 110, 72, W - 220, 196, 14, c.anchor));
  names(ctx, o, f, 168, 880, "#FFFFFF", c.goldOnAnchor, 70);

  // Big wax seal holding the QR
  const cx = W / 2;
  const cy = 800;
  shadowed(ctx, () => {
    ctx.fillStyle = c.sealBorder;
    scallop(ctx, cx, cy, 440, 22, 14);
    ctx.fill();
  }, 30, 12, 0.3);
  ctx.fillStyle = c.gold;
  scallop(ctx, cx, cy, 392, 18, 14);
  ctx.fill();
  ctx.fillStyle = c.sealFill;
  scallop(ctx, cx, cy, 362, 16, 14);
  ctx.fill();
  roundRect(ctx, cx - 235, cy - 235, 470, 470, 26, "#FFFFFF");
  ctx.drawImage(await sharpQr(o.url, 420), cx - 210, cy - 210, 420, 420);
  seal(ctx, c, f, 950, 410, 84, ...SEALS[0]);

  shadowed(ctx, () => roundRect(ctx, 233, 1270, 700, 96, 48, c.gold));
  text(ctx, HOOK_EN, W / 2, 1340, { size: 64, family: f.display, color: c.onGold, max: 640 });

  shadowed(ctx, () => roundRect(ctx, 110, 1400, 946, 196, 22, "#FFFFFF"), 14, 6, 0.18);
  text(ctx, INSTR_GU, W / 2, 1458, { size: 42, family: f.gu, weight: 700, color: c.anchor, max: 880 });
  text(ctx, "૧ QR સ્કેન  ·  ૨ WhatsApp વેરિફાય  ·  ૩ સ્ટેમ્પ", W / 2, 1504, { size: 28, family: f.gu, weight: 600, color: c.text, max: 880 });
  text(ctx, "Scan · Verify once · Collect stamps", W / 2, 1540, { size: 22, family: f.latin, weight: 500, color: c.muted, max: 880 });
  text(ctx, o.url.replace(/^https?:\/\//, ""), W / 2, 1574, { size: 19, family: f.latin, color: c.muted, max: 880 });
}

/** A tiny fixed-seed random, so the confetti is the same every time. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

async function ribbon(ctx: CanvasRenderingContext2D, c: Colors, f: Fonts, o: StandeeContent) {
  sunburst(ctx, W, H, W / 2, H + 220, 28, c.burstA, c.burstB);
  // Confetti around the top and the sides
  const rnd = seeded(7);
  const confetti = [c.gold, "#FFFFFF", c.anchor, c.sealFill];
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const nearCard = x > 200 && x < 966 && y > 380 && y < 1460;
    if (nearCard) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * TAU);
    ctx.fillStyle = rgba(confetti[i % confetti.length]!, 0.85);
    const k = 10 + rnd() * 14;
    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, k * 0.6, 0, TAU);
      ctx.fill();
    } else if (i % 3 === 1) {
      ctx.fillRect(-k, -k * 0.35, k * 2, k * 0.7);
    } else {
      poly(ctx, [
        [0, -k],
        [k, k],
        [-k, k],
      ]);
      ctx.fill();
    }
    ctx.restore();
  }

  names(ctx, o, f, 170, 1000, c.onBurst, c.onBurst, 90, c.halo);
  shadowed(ctx, () => roundRect(ctx, 283, 280, 600, 84, 42, c.anchor));
  text(ctx, HOOK_EN, W / 2, 340, { size: 54, family: f.display, color: c.goldOnAnchor, max: 540 });

  // Ticket card with a corner ribbon
  const x = 233;
  const y = 410;
  const w = 700;
  const h = 720;
  shadowed(ctx, () => roundRect(ctx, x, y, w, h, 30, "#FFFFFF"), 26, 10, 0.25);
  ctx.drawImage(await sharpQr(o.url, 440), x + 130, y + 60, 440, 440);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 30);
  ctx.clip();
  poly(ctx, [
    [x + 70, y],
    [x + 132, y],
    [x, y + 132],
    [x, y + 70],
  ]);
  ctx.fillStyle = c.gold;
  ctx.fill();
  ctx.translate(x + 51, y + 51);
  ctx.rotate(-Math.PI / 4);
  text(ctx, "FREE", 0, 10, { size: 30, family: f.display, color: c.onGold, max: 110 });
  ctx.restore();
  ctx.save();
  ctx.setLineDash([16, 12]);
  ctx.strokeStyle = shade(c.burstA, -0.1);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 40, y + 560);
  ctx.lineTo(x + w - 40, y + 560);
  ctx.stroke();
  ctx.restore();
  text(ctx, INSTR_GU, W / 2, y + 630, { size: 46, family: f.gu, weight: 700, color: c.anchor, max: w - 60 });
  text(ctx, INSTR_EN, W / 2, y + 672, { size: 26, family: f.latin, weight: 500, color: c.muted, max: w - 60 });

  STEPS.forEach(([gu, en], i) => {
    const sx = 270 + i * 313;
    seal(ctx, c, f, sx, 1270, 66, String(i + 1));
    text(ctx, gu, sx, 1392, { size: 32, family: f.gu, weight: 700, color: c.onBurst, max: 290, outline: c.halo });
    text(ctx, en, sx, 1428, { size: 22, family: f.latin, weight: 500, color: c.onBurst, max: 290, outline: c.halo });
  });
  footer(ctx, o.url, f, c.onBurst, 1610, c.halo);
}

/* ---------- square (status post and sticker) ---------- */

async function square(ctx: CanvasRenderingContext2D, c: Colors, f: Fonts, o: StandeeContent, layout: string) {
  const S = 1080;
  if (layout === "seal") stripes(ctx, S, S, c.burstA, c.burstB, 60);
  else sunburst(ctx, S, S, S / 2, S / 2, 22, c.burstA, c.burstB);

  shadowed(ctx, () => roundRect(ctx, 140, 36, 800, 100, 24, c.gold));
  const title = o.nameGu || o.name.toUpperCase();
  ctx.textAlign = "center";
  ctx.fillStyle = c.onGold;
  fitFont(ctx, title, o.nameGu ? 700 : 400, 60, o.nameGu ? f.gu : f.display, 740);
  ctx.fillText(title, S / 2, 106);

  shadowed(ctx, () => roundRect(ctx, 240, 168, 600, 600, 30, "#FFFFFF"), 26, 10, 0.28);
  ctx.drawImage(await sharpQr(o.url, 540), 270, 198, 540, 540);
  seal(ctx, c, f, 862, 196, 82, ...SEALS[0]);

  shadowed(ctx, () => roundRect(ctx, 90, 812, 900, 200, 30, c.anchor));
  ctx.fillStyle = "#FFFFFF";
  fitFont(ctx, INSTR_GU, 700, 56, f.gu, 820);
  ctx.fillText(INSTR_GU, S / 2, 896);
  ctx.fillStyle = c.goldOnAnchor;
  fitFont(ctx, "SCAN TO COLLECT STAMPS", 400, 48, f.display, 820);
  ctx.fillText("SCAN TO COLLECT STAMPS", S / 2, 966);
}

/** Draws a promo design on a canvas already filled to size w × h. */
export async function drawPromo(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isSquare: boolean,
  design: PromoDesign,
  o: StandeeContent,
  f: Fonts,
) {
  const meta = PROMO_DESIGNS[design];
  const c = colors(design, o.accent);
  ctx.save();
  ctx.textBaseline = "alphabetic";
  RES = isSquare ? w / 1080 : w / W;
  if (isSquare) {
    ctx.scale(w / 1080, h / 1080);
    await square(ctx, c, f, o, meta.layout);
  } else {
    ctx.scale(w / W, w / W);
    if (meta.layout === "hero") await hero(ctx, c, f, o);
    else if (meta.layout === "showcase") await showcase(ctx, c, f, o, "illustration" in meta ? meta.illustration : "gift");
    else if (meta.layout === "slash") await slash(ctx, c, f, o);
    else if (meta.layout === "seal") await sealLayout(ctx, c, f, o);
    else await ribbon(ctx, c, f, o);
  }
  ctx.restore();
}
