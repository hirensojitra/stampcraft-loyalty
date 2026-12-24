import { fitFont, rgba, shade, wrapLines } from "./standee-kit";

/**
 * The lucky draw show: a 9:16 animation that replays winners the server already drew, smallest
 * prize first and the top prize last. Every frame is a pure function of time, so the screen, the
 * recorded reel and the sound (scheduled once, on the same clock) always agree.
 */

export const SHOW_W = 1080;
export const SHOW_H = 1920;

export interface ShowReveal {
  rank: number;
  prize: string;
  image: HTMLImageElement | null;
  /** "2 / 3" when one prize has several winners */
  of: string | null;
  name: string;
  phone: string;
  ticketNo: number;
}

export interface ShowLabels {
  luckyDraw: string;
  stats: string;
  prize: (rank: number) => string;
  ticket: string;
  winner: string;
  congrats: string;
  thanks: string;
}

export interface ShowData {
  title: string;
  shopName: string;
  address: string | null;
  logo: HTMLImageElement | null;
  accent: string;
  dates: string;
  maxTicket: number;
  /** In the order the show reveals them: smallest prize first. */
  reveals: ShowReveal[];
  labels: ShowLabels;
  /** Latin display face for numbers and the English headline; text face covers Gujarati too. */
  fonts: { text: string; display: string; headlineIsLatin: boolean };
  /** Set for a practice draw: stamped across every frame, so it can't pass for a real result. */
  practice?: string | null;
}

/** One part of the show. `i` is the winner it belongs to (-1 for the opening and closing parts). */
export interface Segment {
  kind: "intro" | "card" | "roll" | "reveal" | "finale" | "outro";
  start: number;
  end: number;
  i: number;
  /** Roll only: when each new number appears, and the numbers (the last is the real ticket). */
  steps: number[];
  numbers: number[];
}

export interface ShowPlan {
  segments: Segment[];
  duration: number;
}

/** A small, seeded random number generator, so the rolling numbers look the same on every replay. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const easeOutBack = (x: number) => {
  const c = 1.70158;
  const p = clamp01(x) - 1;
  return 1 + (c + 1) * p ** 3 + c * p ** 2;
};
const GOLD = "#FFD25A";

/** Timing: a few winners get a slow, dramatic reveal each; long lists move quicker. */
export function planShow(data: ShowData): ShowPlan {
  const n = data.reveals.length;
  const pace = n <= 5 ? { card: 1.7, roll: 3.4, reveal: 2.8 } : n <= 12 ? { card: 1.1, roll: 2.3, reveal: 2 } : { card: 0.7, roll: 1.5, reveal: 1.3 };
  const segments: Segment[] = [];
  let t = 0;
  const push = (s: Segment) => {
    segments.push(s);
    t = s.end;
  };
  push({ kind: "intro", start: 0, end: 3.6, i: -1, steps: [], numbers: [] });
  data.reveals.forEach((r, i) => {
    const top = i === n - 1;
    const roll = pace.roll * (top ? 1.45 : 1);
    const reveal = pace.reveal * (top ? 1.3 : 1);
    const rand = seeded(r.ticketNo * 7919 + i * 104729);
    const count = Math.max(12, Math.round(roll * 8));
    // Changes come fast at first and slow down until the real number lands.
    const steps = Array.from({ length: count }, (_, k) => roll * ((k + 1) / count) ** 2.1);
    const numbers = steps.map((_, k) => (k === count - 1 ? r.ticketNo : 1 + Math.floor(rand() * Math.max(1, data.maxTicket))));
    push({ kind: "card", start: t, end: t + pace.card, i, steps: [], numbers: [] });
    push({ kind: "roll", start: t, end: t + roll, i, steps, numbers });
    push({ kind: "reveal", start: t, end: t + reveal, i, steps: [], numbers: [] });
  });
  push({ kind: "finale", start: t, end: t + Math.min(30, 3.5 + Math.max(0, n - 6) * 0.6), i: -1, steps: [], numbers: [] });
  push({ kind: "outro", start: t, end: t + 3, i: -1, steps: [], numbers: [] });
  return { segments, duration: t };
}

// ---------- drawing ----------

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A raffle ticket: rounded, with a notch on each side and a dashed tear line. */
function ticketPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = 34;
  const notch = h * 0.13;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h / 2 - notch);
  ctx.arc(x + w, y + h / 2, notch, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + h / 2 + notch);
  ctx.arc(x, y + h / 2, notch, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawTicket(ctx: CanvasRenderingContext2D, data: ShowData, cx: number, cy: number, scale: number, text: string, slide: number, glow: number) {
  const w = 820 * scale;
  const h = 400 * scale;
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx.save();
  if (glow > 0) {
    ctx.shadowColor = rgba(GOLD, 0.9 * glow);
    ctx.shadowBlur = 90 * glow;
  }
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#FFE9A6");
  g.addColorStop(0.5, "#FFC94D");
  g.addColorStop(1, "#F0A12A");
  ticketPath(ctx, x, y, w, h);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ticketPath(ctx, x, y, w, h);
  ctx.clip();
  // Tear line and label.
  ctx.strokeStyle = rgba("#7a4300", 0.45);
  ctx.setLineDash([14, 12]);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.24, y + 24);
  ctx.lineTo(x + w * 0.24, y + h - 24);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.save();
  ctx.translate(x + w * 0.12, cy);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = "#7a4300";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitFont(ctx, data.labels.ticket, 700, 46 * scale, data.fonts.text, h * 0.8);
  ctx.fillText(data.labels.ticket, 0, 0);
  ctx.restore();
  // The number slides in from below, like a slot machine.
  ctx.fillStyle = "#3b1d00";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitFont(ctx, text, 400, 230 * scale, data.fonts.display, w * 0.68);
  ctx.globalAlpha = 1 - slide * 0.6;
  ctx.fillText(text, x + w * 0.62, cy + 16 * scale + slide * 120 * scale);
  ctx.restore();
}

function background(ctx: CanvasRenderingContext2D, data: ShowData, t: number) {
  const g = ctx.createLinearGradient(0, 0, 0, SHOW_H);
  g.addColorStop(0, shade(data.accent, -0.55));
  g.addColorStop(0.55, shade(data.accent, -0.82));
  g.addColorStop(1, "#07060a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SHOW_W, SHOW_H);

  // Slowly turning light rays behind the centre.
  ctx.save();
  ctx.translate(SHOW_W / 2, SHOW_H * 0.48);
  ctx.rotate(t * 0.08);
  for (let i = 0; i < 14; i++) {
    ctx.rotate((Math.PI * 2) / 14);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-90, -1500);
    ctx.lineTo(90, -1500);
    ctx.closePath();
    ctx.fillStyle = rgba("#ffffff", 0.028);
    ctx.fill();
  }
  ctx.restore();
  const glow = ctx.createRadialGradient(SHOW_W / 2, SHOW_H * 0.48, 40, SHOW_W / 2, SHOW_H * 0.48, 760);
  glow.addColorStop(0, rgba(data.accent, 0.45));
  glow.addColorStop(1, rgba(data.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SHOW_W, SHOW_H);

  // Rising sparkles.
  for (let i = 0; i < 46; i++) {
    const r = seeded(i + 11);
    const x = r() * SHOW_W;
    const speed = 30 + r() * 70;
    const y = SHOW_H - ((r() * SHOW_H + t * speed) % (SHOW_H + 40));
    const size = 2 + r() * 5;
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * (1 + r() * 2) + i));
    ctx.fillStyle = i % 3 ? "#ffffff" : GOLD;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function header(ctx: CanvasRenderingContext2D, data: ShowData) {
  const cy = 190;
  if (data.logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(SHOW_W / 2, cy, 78, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.clip();
    const s = Math.max(156 / data.logo.width, 156 / data.logo.height);
    ctx.drawImage(data.logo, SHOW_W / 2 - (data.logo.width * s) / 2, cy - (data.logo.height * s) / 2, data.logo.width * s, data.logo.height * s);
    ctx.restore();
    ctx.lineWidth = 6;
    ctx.strokeStyle = GOLD;
    ctx.beginPath();
    ctx.arc(SHOW_W / 2, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  fitFont(ctx, data.shopName, 700, 60, data.fonts.text, SHOW_W - 160);
  ctx.fillText(data.shopName, SHOW_W / 2, data.logo ? cy + 150 : cy + 20);
}

function footer(ctx: CanvasRenderingContext2D, data: ShowData) {
  ctx.fillStyle = rgba("#ffffff", 0.7);
  ctx.textAlign = "center";
  fitFont(ctx, `${data.title} · ${data.dates}`, 500, 38, data.fonts.text, SHOW_W - 160);
  ctx.fillText(`${data.title} · ${data.dates}`, SHOW_W / 2, SHOW_H - 90);
}

function pill(ctx: CanvasRenderingContext2D, data: ShowData, text: string, cx: number, cy: number, size: number, fill: string, ink: string) {
  ctx.font = `800 ${size}px ${data.fonts.text}`;
  const w = ctx.measureText(text).width + size * 1.4;
  const h = size * 1.75;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + size * 0.05);
  ctx.textBaseline = "alphabetic";
}

/** Writes text on up to `maxLines` lines, centred, shrinking the font until it fits. */
function block(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, cy: number, maxW: number, maxLines = 2) {
  let px = size;
  let lines: string[] = [];
  for (; px > size * 0.4; px -= size * 0.06) {
    ctx.font = `${weight} ${px}px ${family}`;
    lines = wrapLines(ctx, text, maxW);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxW)) break;
  }
  const lh = px * 1.18;
  const top = cy - ((lines.length - 1) * lh) / 2;
  ctx.textAlign = "center";
  lines.forEach((l, i) => ctx.fillText(l, SHOW_W / 2, top + i * lh));
  return lines.length * lh;
}

function confetti(ctx: CanvasRenderingContext2D, seed: number, age: number, cx: number, cy: number, count: number) {
  if (age < 0 || age > 4) return;
  const colours = [GOLD, "#ffffff", "#FF6B6B", "#4FD1C5", "#A78BFA", "#F6AD55"];
  const r = seeded(seed);
  for (let i = 0; i < count; i++) {
    const angle = r() * Math.PI * 2;
    const speed = 500 + r() * 1100;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed - 700;
    const drag = Math.exp(-age * 1.6);
    const x = cx + (vx * (1 - drag)) / 1.6;
    const y = cy + (vy * (1 - drag)) / 1.6 + 420 * age * age;
    const w = 12 + r() * 14;
    const spin = r() * 10;
    ctx.save();
    ctx.globalAlpha = clamp01(1.4 - age / 3);
    ctx.translate(x, y);
    ctx.rotate(spin * age + angle);
    ctx.scale(1, Math.abs(Math.cos(age * (4 + spin))));
    ctx.fillStyle = colours[i % colours.length]!;
    ctx.fillRect(-w / 2, -w / 4, w, w / 2);
    ctx.restore();
  }
}

function drawPhoto(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, size: number) {
  ctx.save();
  roundRect(ctx, cx - size / 2, cy - size / 2, size, size, 40);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.clip();
  const s = Math.max(size / img.width, size / img.height);
  ctx.drawImage(img, cx - (img.width * s) / 2, cy - (img.height * s) / 2, img.width * s, img.height * s);
  ctx.restore();
  ctx.lineWidth = 8;
  ctx.strokeStyle = GOLD;
  roundRect(ctx, cx - size / 2, cy - size / 2, size, size, 40);
  ctx.stroke();
}

function headline(ctx: CanvasRenderingContext2D, data: ShowData, text: string, cy: number, size: number) {
  ctx.fillStyle = GOLD;
  ctx.shadowColor = rgba("#000000", 0.35);
  ctx.shadowBlur = 24;
  const family = data.fonts.headlineIsLatin ? data.fonts.display : data.fonts.text;
  fitFont(ctx, text, data.fonts.headlineIsLatin ? 400 : 800, size, family, SHOW_W - 140);
  ctx.textAlign = "center";
  ctx.fillText(text, SHOW_W / 2, cy);
  ctx.shadowBlur = 0;
}

/** The part of the show playing at time `t`. */
export function segmentAt(plan: ShowPlan, t: number) {
  return plan.segments.find((s) => t >= s.start && t < s.end) ?? plan.segments[plan.segments.length - 1]!;
}

/**
 * A picture layered between the background and the text: the 3D drum, tickets and confetti.
 * When it is given, the flat ticket and the reveal confetti are left out.
 */
export type ShowLayer = (t: number) => CanvasImageSource | null;

/** Draws the show at time `t` (seconds). */
export function renderShow(ctx: CanvasRenderingContext2D, data: ShowData, plan: ShowPlan, t: number, layer?: ShowLayer | null) {
  background(ctx, data, t);
  const pic = layer ? layer(t) : null;
  if (pic) ctx.drawImage(pic, 0, 0, SHOW_W, SHOW_H);
  const flat = !pic;
  header(ctx, data);
  const seg = segmentAt(plan, t);
  const u = Math.min(t, plan.duration) - seg.start;
  const midY = SHOW_H * 0.52;

  if (seg.kind === "intro") {
    const pop = easeOutBack(u / 0.7);
    ctx.save();
    ctx.translate(SHOW_W / 2, midY - 300);
    ctx.scale(pop, pop);
    ctx.translate(-SHOW_W / 2, -(midY - 300));
    headline(ctx, data, data.labels.luckyDraw, midY - 250, 170);
    ctx.restore();
    ctx.globalAlpha = easeOut((u - 0.5) / 0.5);
    ctx.fillStyle = "#ffffff";
    block(ctx, data.title, 800, 84, data.fonts.text, midY - 90, SHOW_W - 160);
    ctx.globalAlpha = easeOut((u - 0.9) / 0.5);
    ctx.fillStyle = rgba("#ffffff", 0.85);
    ctx.font = `600 46px ${data.fonts.text}`;
    ctx.fillText(data.labels.stats, SHOW_W / 2, midY + 30);
    if (flat) {
      ctx.globalAlpha = easeOut((u - 1.2) / 0.5);
      const wobble = Math.sin(u * 3) * 0.04;
      ctx.save();
      ctx.translate(SHOW_W / 2, midY + 330);
      ctx.rotate(wobble);
      drawTicket(ctx, data, 0, 0, 0.85, "?", 0, 0.5 + 0.5 * Math.sin(u * 4));
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  } else if (seg.kind === "finale") {
    headline(ctx, data, data.labels.congrats, 470, 120);
    const list = [...data.reveals].reverse();
    const rowH = 132;
    const top = 560;
    const area = SHOW_H - 230 - top;
    const span = seg.end - seg.start;
    const extra = Math.max(0, list.length * rowH - area);
    const scroll = extra * clamp01((u - 1.2) / Math.max(0.1, span - 2.4));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, SHOW_W, area);
    ctx.clip();
    list.forEach((r, i) => {
      const y = top + i * rowH - scroll;
      if (y < top - rowH || y > top + area) return;
      const appear = easeOut((u - i * 0.12) / 0.4);
      ctx.globalAlpha = appear;
      const x = 80 + (1 - appear) * 80;
      roundRect(ctx, x, y + 8, SHOW_W - 160, rowH - 18, 26);
      ctx.fillStyle = rgba("#ffffff", i === 0 ? 0.2 : 0.11);
      ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `400 54px ${data.fonts.display}`;
      ctx.fillText(`#${r.rank}`, x + 30, y + rowH / 2);
      ctx.fillStyle = "#ffffff";
      fitFont(ctx, r.prize, 700, 46, data.fonts.text, 470);
      ctx.fillText(r.prize, x + 140, y + rowH / 2 - 22);
      ctx.fillStyle = rgba("#ffffff", 0.78);
      fitFont(ctx, `${r.name} · ${r.phone}`, 600, 38, data.fonts.text, 470);
      ctx.fillText(`${r.name} · ${r.phone}`, x + 140, y + rowH / 2 + 26);
      ctx.textAlign = "right";
      ctx.fillStyle = GOLD;
      ctx.font = `400 50px ${data.fonts.display}`;
      ctx.fillText(`#${r.ticketNo}`, x + SHOW_W - 190, y + rowH / 2);
      ctx.textBaseline = "alphabetic";
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    confetti(ctx, 99, u, SHOW_W / 2, 420, 140);
    confetti(ctx, 98, u - 1.4, 200, 600, 70);
    confetti(ctx, 97, u - 2.1, SHOW_W - 200, 600, 70);
  } else if (seg.kind === "outro") {
    const fade = easeOut(u / 0.6);
    ctx.globalAlpha = fade;
    headline(ctx, data, data.labels.thanks, midY - 60, 110);
    ctx.fillStyle = "#ffffff";
    block(ctx, data.shopName, 800, 76, data.fonts.text, midY + 90, SHOW_W - 160);
    if (data.address) {
      ctx.fillStyle = rgba("#ffffff", 0.75);
      block(ctx, data.address, 500, 40, data.fonts.text, midY + 230, SHOW_W - 200, 3);
    }
    ctx.globalAlpha = 1;
  } else {
    const r = data.reveals[seg.i]!;
    const top = seg.i === data.reveals.length - 1;
    if (seg.kind === "card") {
      const slide = 1 - easeOut(u / 0.45);
      ctx.save();
      ctx.translate(slide * SHOW_W * 0.6, 0);
      ctx.globalAlpha = 1 - slide;
      pill(ctx, data, data.labels.prize(r.rank), SHOW_W / 2, r.image ? 470 : 620, 46, top ? GOLD : data.accent, top ? "#3b1d00" : "#ffffff");
      ctx.fillStyle = "#ffffff";
      if (r.image) {
        drawPhoto(ctx, r.image, SHOW_W / 2, 860, 520);
        block(ctx, r.prize, 800, 92, data.fonts.text, 1260, SHOW_W - 160);
      } else {
        ctx.fillStyle = top ? GOLD : "#ffffff";
        block(ctx, r.prize, 800, 150, data.fonts.text, midY, SHOW_W - 140);
      }
      if (r.of) {
        ctx.fillStyle = rgba("#ffffff", 0.75);
        ctx.font = `600 44px ${data.fonts.text}`;
        ctx.textAlign = "center";
        ctx.fillText(r.of, SHOW_W / 2, r.image ? 1400 : midY + 200);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    } else {
      // Prize stays at the top for context while the ticket rolls.
      ctx.fillStyle = rgba("#ffffff", 0.92);
      const label = `${data.labels.prize(r.rank)} · ${r.prize}${r.of ? ` (${r.of})` : ""}`;
      block(ctx, label, 700, 52, data.fonts.text, 470, SHOW_W - 160);
      let text: string;
      let slide = 0;
      let scale = 1;
      let glow = 0;
      if (seg.kind === "roll") {
        let k = seg.steps.findIndex((s) => u < s);
        if (k < 0) k = seg.steps.length - 1;
        text = `#${seg.numbers[k]}`;
        const since = u - (k ? seg.steps[k - 1]! : 0);
        slide = 1 - easeOut(since / 0.07);
        scale = 1 + Math.sin(u * 30) * 0.008 * (1 - u / (seg.end - seg.start));
      } else {
        text = `#${r.ticketNo}`;
        scale = 1 + 0.1 * Math.sin(Math.min(1, u / 0.35) * Math.PI);
        glow = 1;
      }
      if (flat) drawTicket(ctx, data, SHOW_W / 2, midY - 40, scale, text, slide, glow);
      if (seg.kind === "reveal") {
        const up = easeOutBack((u - 0.2) / 0.6);
        ctx.globalAlpha = clamp01((u - 0.15) / 0.3);
        pill(ctx, data, data.labels.winner, SHOW_W / 2, midY - 330, 44, GOLD, "#3b1d00");
        ctx.fillStyle = "#ffffff";
        ctx.save();
        ctx.translate(0, (1 - up) * 120);
        block(ctx, r.name, 800, 110, data.fonts.text, midY + 300, SHOW_W - 160, 1);
        ctx.fillStyle = rgba("#ffffff", 0.8);
        ctx.font = `600 54px ${data.fonts.text}`;
        ctx.fillText(r.phone, SHOW_W / 2, midY + 410);
        ctx.restore();
        ctx.globalAlpha = 1;
        if (flat) {
          confetti(ctx, r.ticketNo + seg.i, u, SHOW_W / 2, midY - 40, top ? 220 : 120);
          if (top) confetti(ctx, r.ticketNo + 77, u - 0.5, SHOW_W / 2, midY - 240, 160);
        }
      }
    }
  }
  footer(ctx, data);
  if (data.practice) practiceMark(ctx, data, data.practice);
}

/** A band across the top and large faint words across the middle of every frame. */
function practiceMark(ctx: CanvasRenderingContext2D, data: ShowData, text: string) {
  ctx.save();
  ctx.fillStyle = "rgba(220, 38, 38, 0.92)";
  ctx.fillRect(0, 0, SHOW_W, 96);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitFont(ctx, text, 800, 52, data.fonts.text, SHOW_W - 80);
  ctx.fillText(text, SHOW_W / 2, 50);
  ctx.translate(SHOW_W / 2, SHOW_H / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.fillStyle = "rgba(255, 255, 255, 0.10)";
  fitFont(ctx, text, 900, 150, data.fonts.text, SHOW_H * 0.9);
  for (const y of [-520, 0, 520]) ctx.fillText(text, 0, y);
  ctx.restore();
}

// ---------- sound ----------

function noiseBuffer(ac: BaseAudioContext) {
  const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  return buf;
}

function tone(ac: BaseAudioContext, out: AudioNode, type: OscillatorType, freq: number, at: number, len: number, vol: number, attack = 0.005) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + len + 0.05);
}

function noise(ac: BaseAudioContext, out: AudioNode, buf: AudioBuffer, at: number, len: number, vol: number, filter: BiquadFilterType, freq: number, rise = false) {
  const s = ac.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  const f = ac.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  const g = ac.createGain();
  if (rise) {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + len * 0.95);
    g.gain.linearRampToValueAtTime(0, at + len);
  } else {
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  }
  s.connect(f).connect(g).connect(out);
  s.start(at);
  s.stop(at + len + 0.05);
}

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Schedules the whole soundtrack on `ac`, starting at `t0`: a festive bed, ticks, drum rolls and chimes. */
export function scheduleSound(ac: BaseAudioContext, out: AudioNode, plan: ShowPlan, t0: number) {
  const buf = noiseBuffer(ac);
  const music = ac.createGain();
  music.gain.value = 0.55;
  music.connect(out);
  const fx = ac.createGain();
  fx.gain.value = 0.9;
  fx.connect(out);

  // Music: I–V–vi–IV in C, pad, bass and a light beat, ducked while tickets roll.
  const beat = 60 / 116;
  const chords = [
    [60, 64, 67],
    [55, 59, 62],
    [57, 60, 64],
    [53, 57, 60],
  ];
  const end = plan.duration;
  for (let bar = 0; bar * 4 * beat < end; bar++) {
    const at = t0 + bar * 4 * beat;
    const chord = chords[bar % 4]!;
    for (const n of chord) tone(ac, music, "triangle", midi(n), at, 4 * beat, 0.035, 0.4);
    for (let b = 0; b < 4; b++) {
      const bt = at + b * beat;
      if (bt - t0 > end) break;
      // Kick
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.frequency.setValueAtTime(140, bt);
      o.frequency.exponentialRampToValueAtTime(45, bt + 0.14);
      g.gain.setValueAtTime(0.32, bt);
      g.gain.exponentialRampToValueAtTime(0.0001, bt + 0.2);
      o.connect(g).connect(music);
      o.start(bt);
      o.stop(bt + 0.25);
      if (b % 2 === 0) tone(ac, music, "sine", midi(chord[0]! - 24), bt, beat * 1.8, 0.12);
      noise(ac, music, buf, bt + beat / 2, 0.05, 0.05, "highpass", 7000);
      // Arpeggio sparkle
      tone(ac, music, "sine", midi(chord[b % 3]! + 12), bt + beat / 2, beat * 0.8, 0.03);
    }
  }

  for (const s of plan.segments) {
    const at = t0 + s.start;
    const len = s.end - s.start;
    if (s.kind === "intro") {
      noise(ac, fx, buf, at, 0.9, 0.25, "bandpass", 1200, true);
      [72, 76, 79, 84].forEach((n, i) => tone(ac, fx, "triangle", midi(n), at + 0.8 + i * 0.09, 1.2, 0.12));
    } else if (s.kind === "card") {
      noise(ac, fx, buf, at, 0.35, 0.18, "bandpass", 2200);
    } else if (s.kind === "roll") {
      music.gain.setTargetAtTime(0.18, at, 0.15);
      noise(ac, fx, buf, at, len, 0.12, "bandpass", 400, true);
      s.steps.forEach((st, k) => tone(ac, fx, "square", 1500 + k * 12, at + st, 0.03, 0.06));
    } else if (s.kind === "reveal") {
      music.gain.setTargetAtTime(0.55, at + 0.4, 0.3);
      const lift = s.i === plan.segments.filter((x) => x.kind === "reveal").length - 1 ? 12 : 0;
      [72, 76, 79, 84, 88].forEach((n, i) => tone(ac, fx, "triangle", midi(n + lift), at + i * 0.07, 1.6, 0.14));
      tone(ac, fx, "sine", midi(48), at, 1.2, 0.3);
      noise(ac, fx, buf, at, 1.4, 0.12, "highpass", 3000);
    } else if (s.kind === "finale") {
      [60, 64, 67, 72, 76, 79].forEach((n, i) => tone(ac, fx, "triangle", midi(n + 12), at + i * 0.06, 2.2, 0.1));
      noise(ac, fx, buf, at, 2, 0.1, "highpass", 2500);
    } else if (s.kind === "outro") {
      for (const n of [48, 55, 60, 64, 67]) tone(ac, fx, "triangle", midi(n), at, len, 0.07, 0.3);
    }
  }
  // Fade everything out at the end.
  const stop = t0 + end;
  music.gain.setValueAtTime(0.55, stop - 1.6);
  music.gain.linearRampToValueAtTime(0, stop - 0.1);
}
