import { readableInk } from "@/lib/color";
import { STANDEE_PAPER, isPromoDesign, type StandeeDesign, type StandeeSize } from "@/lib/standee";
import { cssFontFamily, drawPlate, fitFont, qr, rgba, wrapLines } from "./standee-kit";
import { drawPromo } from "./standee-promo";

export interface StandeeContent {
  url: string;
  name: string;
  nameGu: string | null;
  tagline: string | null;
  accent: string;
}

/** Colours and extras of one design. Text on the page uses head/sub; text inside the QR ticket uses cardInk/cardSub. */
interface Theme {
  bg: string;
  head: string;
  sub: string;
  card: string;
  cardStroke: string;
  cardStrokeWidth: number;
  cardInk: string;
  cardSub: string;
  perf: string;
  dot: string;
  dotInk: string;
  footer: string;
  seal: boolean;
  /** A soft light behind the QR ticket. */
  glow?: string;
  /** Dark cards put a white plate behind the QR so phones read it easily. */
  qrPlate?: boolean;
  decorate?: (ctx: CanvasRenderingContext2D, w: number, h: number, s: number) => void;
}

function theme(design: StandeeDesign, accent: string): Theme {
  const onAccent = readableInk(accent);
  switch (design) {
    case "bold":
      return {
        bg: accent,
        head: onAccent,
        sub: rgba(onAccent, 0.8),
        card: "#FFFFFF",
        cardStroke: "#FFFFFF",
        cardStrokeWidth: 0,
        cardInk: "#18181B",
        cardSub: "#57534E",
        perf: "#D6D3CC",
        dot: onAccent,
        dotInk: accent,
        footer: rgba(onAccent, 0.7),
        seal: false,
        decorate(ctx, w, h, s) {
          ctx.fillStyle = rgba(onAccent, 0.09);
          for (const [x, y, r] of [
            [w * 0.05, h * 0.06, 260],
            [w * 0.98, h * 0.5, 320],
            [w * 0.1, h * 0.96, 220],
          ] as const) {
            ctx.beginPath();
            ctx.arc(x, y, r * s, 0, Math.PI * 2);
            ctx.fill();
          }
        },
      };
    case "minimal":
      return {
        bg: "#FFFFFF",
        head: "#111111",
        sub: "#6B6B6B",
        card: "#FFFFFF",
        cardStroke: "#111111",
        cardStrokeWidth: 4,
        cardInk: "#111111",
        cardSub: "#6B6B6B",
        perf: "#111111",
        dot: "#111111",
        dotInk: "#FFFFFF",
        footer: "#8A8A8A",
        seal: false,
        decorate(ctx, w, h, s) {
          ctx.fillStyle = accent;
          ctx.fillRect(0, 0, w, 22 * s);
          ctx.fillRect(w / 2 - 60 * s, h - 40 * s, 120 * s, 8 * s);
        },
      };
    case "festive": {
      const gold = "#E8B64C";
      return {
        bg: "#5B0F1A",
        head: "#FBEBC8",
        sub: gold,
        card: "#FFF8EC",
        cardStroke: gold,
        cardStrokeWidth: 5,
        cardInk: "#3A0A12",
        cardSub: "#7A4A2A",
        perf: gold,
        dot: gold,
        dotInk: "#3A0A12",
        footer: rgba(gold, 0.8),
        seal: false,
        decorate(ctx, w, h, s) {
          // Double gold border
          ctx.strokeStyle = gold;
          ctx.lineWidth = 6 * s;
          ctx.strokeRect(30 * s, 30 * s, w - 60 * s, h - 60 * s);
          ctx.lineWidth = 2 * s;
          ctx.setLineDash([4 * s, 10 * s]);
          ctx.strokeRect(48 * s, 48 * s, w - 96 * s, h - 96 * s);
          ctx.setLineDash([]);
          // Rangoli flowers in the corners
          const flower = (cx: number, cy: number) => {
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              ctx.fillStyle = i % 2 ? gold : accent;
              ctx.beginPath();
              ctx.ellipse(cx + Math.cos(a) * 26 * s, cy + Math.sin(a) * 26 * s, 16 * s, 8 * s, a, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = gold;
            ctx.beginPath();
            ctx.arc(cx, cy, 10 * s, 0, Math.PI * 2);
            ctx.fill();
          };
          const c = 48 * s;
          flower(c, c);
          flower(w - c, c);
          flower(c, h - c);
          flower(w - c, h - c);
        },
      };
    }
    case "night":
      return {
        bg: "#121214",
        head: "#F5F5F4",
        sub: "#A8A29E",
        card: "#1C1C1F",
        cardStroke: accent,
        cardStrokeWidth: 4,
        cardInk: "#F5F5F4",
        cardSub: "#A8A29E",
        perf: "#3F3F46",
        dot: accent,
        dotInk: onAccent,
        footer: "#71717A",
        seal: true,
        glow: accent,
        qrPlate: true,
      };
    default:
      return {
        bg: "#FAF8F2",
        head: "#18181B",
        sub: "#57534E",
        card: "#FFFFFF",
        cardStroke: "#E7E5E0",
        cardStrokeWidth: 3,
        cardInk: "#18181B",
        cardSub: "#57534E",
        perf: "#D6D3CC",
        dot: accent,
        dotInk: "#FFFFFF",
        footer: "#8A847D",
        seal: true,
      };
  }
}

function drawGlow(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawSeal(ctx: CanvasRenderingContext2D, accent: string, x: number, y: number, s: number) {
  const ink = readableInk(accent);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-12 * Math.PI) / 180);
  const r = 74 * s;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4 * s;
  ctx.setLineDash([9 * s, 7 * s]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 11 * s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, 0);
  ctx.lineTo(-r * 0.08, r * 0.27);
  ctx.lineTo(r * 0.38, -r * 0.26);
  ctx.stroke();
  ctx.restore();
}

/** Draws the standee. `scale` shrinks it for gallery thumbnails. */
export async function drawStandee(
  canvas: HTMLCanvasElement,
  opts: StandeeContent & { design: StandeeDesign; size: StandeeSize; scale?: number; watermark?: string | null },
) {
  const paper = STANDEE_PAPER[opts.size];
  const k = opts.scale ?? 1;
  const w = Math.round(paper.w * k);
  const h = Math.round(paper.h * k);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const th = theme(opts.design, opts.accent);

  const gu = cssFontFamily("--font-anek", "sans-serif");
  const latin = cssFontFamily("--font-inter", "sans-serif");
  await Promise.all([
    document.fonts.load(`700 64px ${gu}`, "ગુજરાતી"),
    document.fonts.load(`600 40px ${latin}`, "Scan"),
  ]).catch(() => undefined);

  if (isPromoDesign(opts.design)) {
    const display = cssFontFamily("--font-display", "Impact, sans-serif");
    await document.fonts.load(`400 60px ${display}`, "SCAN").catch(() => undefined);
    await drawPromo(ctx, w, h, paper.square, opts.design, opts, { gu, latin, display });
  } else {
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, w, h);
    if (paper.square) await drawSquare(ctx, w, h, th, opts, gu, latin);
    else await drawPortrait(ctx, w, h, th, opts, gu, latin);
  }

  if (opts.watermark) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.textAlign = "center";
    ctx.font = `800 ${w * 0.11}px ${latin}`;
    ctx.fillStyle = "rgba(24, 24, 27, 0.16)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = w * 0.004;
    for (const dy of [-h * 0.3, 0, h * 0.3]) {
      ctx.fillText(opts.watermark, 0, dy);
      ctx.strokeText(opts.watermark, 0, dy);
    }
    ctx.restore();
  }
}

async function drawPortrait(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  th: Theme,
  opts: StandeeContent,
  gu: string,
  latin: string,
) {
  const s = w / 1166; // layout is drawn for A5 and scaled; every A size has the same shape
  th.decorate?.(ctx, w, h, s);

  const margin = 90 * s;
  const inner = w - margin * 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Shop name: Gujarati first, English below
  let y = 170 * s;
  ctx.fillStyle = th.head;
  if (opts.nameGu) {
    ctx.font = `700 ${78 * s}px ${gu}`;
    for (const line of wrapLines(ctx, opts.nameGu, inner)) {
      ctx.fillText(line, w / 2, y);
      y += 92 * s;
    }
    ctx.font = `600 ${40 * s}px ${latin}`;
    ctx.fillStyle = th.sub;
    ctx.fillText(opts.name, w / 2, y - 18 * s);
    y += 40 * s;
  } else {
    ctx.font = `700 ${70 * s}px ${latin}`;
    for (const line of wrapLines(ctx, opts.name, inner)) {
      ctx.fillText(line, w / 2, y);
      y += 84 * s;
    }
  }
  if (opts.tagline) {
    ctx.font = `400 ${30 * s}px ${latin}`;
    ctx.fillStyle = th.sub;
    for (const line of wrapLines(ctx, opts.tagline, inner)) {
      ctx.fillText(line, w / 2, y);
      y += 40 * s;
    }
  }

  // Ticket holding the QR
  const ticketTop = y + 40 * s;
  const ticketW = 760 * s;
  const ticketX = (w - ticketW) / 2;
  const qrSize = 500 * s;
  const ticketH = qrSize + 280 * s;
  if (th.glow) drawGlow(ctx, th.glow, w / 2, ticketTop + ticketH / 2, 620 * s);
  ctx.fillStyle = th.card;
  ctx.beginPath();
  ctx.roundRect(ticketX, ticketTop, ticketW, ticketH, 28 * s);
  ctx.fill();
  if (th.cardStrokeWidth) {
    ctx.strokeStyle = th.cardStroke;
    ctx.lineWidth = th.cardStrokeWidth * s;
    ctx.stroke();
  }

  const qrX = (w - qrSize) / 2;
  const qrY = ticketTop + 48 * s;
  if (th.qrPlate) drawPlate(ctx, qrX, qrY, qrSize, s * 0.7);
  ctx.drawImage(await qr(opts.url, qrSize), qrX, qrY, qrSize, qrSize);

  // Perforation with side notches cut in the page colour
  const perfY = qrY + qrSize + 44 * s;
  ctx.save();
  ctx.setLineDash([14 * s, 10 * s]);
  ctx.strokeStyle = th.perf;
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(ticketX + 40 * s, perfY);
  ctx.lineTo(ticketX + ticketW - 40 * s, perfY);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = th.bg;
  for (const notchX of [ticketX, ticketX + ticketW]) {
    ctx.beginPath();
    ctx.arc(notchX, perfY, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main instruction (Gujarati) + English
  ctx.fillStyle = th.cardInk;
  ctx.font = `700 ${54 * s}px ${gu}`;
  ctx.fillText("સ્કેન કરો અને સ્ટેમ્પ મેળવો", w / 2, perfY + 92 * s);
  ctx.font = `500 ${32 * s}px ${latin}`;
  ctx.fillStyle = th.cardSub;
  ctx.fillText("Scan to collect your loyalty stamp", w / 2, perfY + 148 * s);

  if (th.seal) drawSeal(ctx, opts.accent, ticketX + ticketW - 40 * s, ticketTop + 20 * s, s);

  // Steps (a real sequence, so numbered)
  const steps: [string, string][] = [
    ["QR કોડ સ્કેન કરો", "Scan the QR code"],
    ["એક વાર WhatsApp પર વેરિફાય કરો", "Verify once on WhatsApp"],
    ["કાઉન્ટર પર સ્ક્રીન બતાવો", "Show your screen at the counter"],
  ];
  let sy = ticketTop + ticketH + 100 * s;
  const stepX = ticketX + 10 * s;
  steps.forEach(([g, e], i) => {
    ctx.fillStyle = th.dot;
    ctx.beginPath();
    ctx.arc(stepX + 26 * s, sy - 14 * s, 26 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = th.dotInk;
    ctx.font = `700 ${28 * s}px ${latin}`;
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), stepX + 26 * s, sy - 4 * s);
    ctx.textAlign = "left";
    ctx.fillStyle = th.head;
    ctx.font = `600 ${36 * s}px ${gu}`;
    ctx.fillText(g, stepX + 76 * s, sy - 6 * s);
    ctx.fillStyle = th.sub;
    ctx.font = `400 ${26 * s}px ${latin}`;
    ctx.fillText(e, stepX + 76 * s, sy + 32 * s);
    sy += 100 * s;
  });

  // Footer link
  ctx.textAlign = "center";
  ctx.fillStyle = th.footer;
  ctx.font = `400 ${24 * s}px ${latin}`;
  ctx.fillText(opts.url.replace(/^https?:\/\//, ""), w / 2, Math.max(h - 70 * s, sy + 10 * s));
}

/** Square post and sticker: name, QR, one line of instruction. */
async function drawSquare(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  th: Theme,
  opts: StandeeContent,
  gu: string,
  latin: string,
) {
  const s = w / 1080;
  th.decorate?.(ctx, w, h, s * 0.9);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const title = opts.nameGu || opts.name;
  ctx.fillStyle = th.head;
  fitFont(ctx, title, 700, 72 * s, opts.nameGu ? gu : latin, w - 160 * s);
  ctx.fillText(title, w / 2, 128 * s);

  const cardSize = 660 * s;
  const cardX = (w - cardSize) / 2;
  const cardY = 170 * s;
  if (th.glow) drawGlow(ctx, th.glow, w / 2, cardY + cardSize / 2, 520 * s);
  ctx.fillStyle = th.card;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardSize, cardSize, 32 * s);
  ctx.fill();
  if (th.cardStrokeWidth) {
    ctx.strokeStyle = th.cardStroke;
    ctx.lineWidth = th.cardStrokeWidth * s;
    ctx.stroke();
  }
  const qrSize = 580 * s;
  const qrX = (w - qrSize) / 2;
  const qrY = cardY + (cardSize - qrSize) / 2;
  if (th.qrPlate) drawPlate(ctx, qrX, qrY, qrSize, s * 0.6);
  ctx.drawImage(await qr(opts.url, qrSize), qrX, qrY, qrSize, qrSize);

  ctx.fillStyle = th.head;
  fitFont(ctx, "સ્કેન કરો અને સ્ટેમ્પ મેળવો", 700, 56 * s, gu, w - 160 * s);
  ctx.fillText("સ્કેન કરો અને સ્ટેમ્પ મેળવો", w / 2, cardY + cardSize + 92 * s);
  ctx.fillStyle = th.sub;
  ctx.font = `500 ${32 * s}px ${latin}`;
  ctx.fillText("Scan to collect your loyalty stamp", w / 2, cardY + cardSize + 146 * s);
}
