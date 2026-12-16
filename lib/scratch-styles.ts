import type { DictKey } from "./i18n";

/** Pattern drawn on the scratch-off layer. */
type Pattern = "sparkle" | "dots" | "holo" | "confetti" | "rangoli" | "stars" | "waves" | "grain" | "coins" | "glitter";

export interface ScratchStyle {
  id: string;
  nameKey: DictKey;
  /** Colours of the scratch-off layer, top-left to bottom-right. */
  coat: string[];
  pattern: Pattern;
  patternColor: string;
  /** "Scratch here" text on the layer. */
  label: string;
  /** CSS background of the frame around the card. */
  frame: string;
  /** Text on the frame. */
  frameInk: string;
  /** Background under the layer, where the result shows. */
  inside: string;
  /** Flakes that fall while scratching. */
  flakes: string[];
}

export const SCRATCH_STYLES: ScratchStyle[] = [
  {
    id: "silver",
    nameKey: "scratchStyle.silver",
    coat: ["#a9aeb5", "#eef0f2", "#cdd1d6", "#9298a0"],
    pattern: "sparkle",
    patternColor: "rgba(255,255,255,0.55)",
    label: "#474c54",
    frame: "linear-gradient(135deg,#3d424a,#1d2026)",
    frameInk: "#f3f4f6",
    inside: "#fbfbfa",
    flakes: ["#c4c8ce", "#e6e8eb", "#9aa0a8"],
  },
  {
    id: "gold",
    nameKey: "scratchStyle.gold",
    coat: ["#a87a22", "#f6dc85", "#d7a63c", "#8e6216"],
    pattern: "glitter",
    patternColor: "rgba(255,250,225,0.7)",
    label: "#4f3504",
    frame: "linear-gradient(135deg,#7d1d22,#430d12)",
    frameInk: "#f6dc85",
    inside: "#fffaf0",
    flakes: ["#e9c15e", "#f6dc85", "#b5862a"],
  },
  {
    id: "rose",
    nameKey: "scratchStyle.rose",
    coat: ["#c08378", "#f7d6ce", "#dea89d", "#a86b62"],
    pattern: "dots",
    patternColor: "rgba(255,255,255,0.4)",
    label: "#62302a",
    frame: "linear-gradient(135deg,#f6cdc6,#e39f9b)",
    frameInk: "#5a2626",
    inside: "#fff7f5",
    flakes: ["#e7b3a9", "#f7d6ce", "#c08378"],
  },
  {
    id: "holo",
    nameKey: "scratchStyle.holo",
    coat: ["#a5b4fc", "#f0abfc", "#fde68a", "#99f6e4", "#a5b4fc"],
    pattern: "holo",
    patternColor: "rgba(255,255,255,0.6)",
    label: "#332b5e",
    frame: "linear-gradient(135deg,#1e1b4b,#3b2f8f)",
    frameInk: "#e0e7ff",
    inside: "#fafaff",
    flakes: ["#c7d2fe", "#f5d0fe", "#fef3c7", "#ccfbf1"],
  },
  {
    id: "confetti",
    nameKey: "scratchStyle.confetti",
    coat: ["#6d28d9", "#a855f7", "#ec4899"],
    pattern: "confetti",
    patternColor: "#fde047",
    label: "#ffffff",
    frame: "linear-gradient(135deg,#fdf2f8,#ede9fe)",
    frameInk: "#6b21a8",
    inside: "#fffbff",
    flakes: ["#fde047", "#f472b6", "#a78bfa", "#34d399"],
  },
  {
    id: "festive",
    nameKey: "scratchStyle.festive",
    coat: ["#c2410c", "#f97316", "#b91c1c"],
    pattern: "rangoli",
    patternColor: "rgba(253,224,71,0.75)",
    label: "#fff7ed",
    frame: "linear-gradient(135deg,#7c2d12,#450a0a)",
    frameInk: "#fdba74",
    inside: "#fff8ef",
    flakes: ["#fb923c", "#fde047", "#dc2626"],
  },
  {
    id: "midnight",
    nameKey: "scratchStyle.midnight",
    coat: ["#0b1226", "#1e3a8a", "#0b1226"],
    pattern: "stars",
    patternColor: "rgba(224,231,255,0.9)",
    label: "#e0e7ff",
    frame: "linear-gradient(135deg,#020617,#1e293b)",
    frameInk: "#c7d2fe",
    inside: "#f8fafc",
    flakes: ["#1e3a8a", "#312e81", "#e0e7ff"],
  },
  {
    id: "mint",
    nameKey: "scratchStyle.mint",
    coat: ["#2dd4bf", "#a7f3d0", "#34d399"],
    pattern: "waves",
    patternColor: "rgba(255,255,255,0.45)",
    label: "#064e3b",
    frame: "linear-gradient(135deg,#ecfdf5,#c6f6df)",
    frameInk: "#065f46",
    inside: "#fbfffd",
    flakes: ["#5eead4", "#a7f3d0", "#10b981"],
  },
  {
    id: "kraft",
    nameKey: "scratchStyle.kraft",
    coat: ["#9a6a43", "#c9a074", "#875b39"],
    pattern: "grain",
    patternColor: "rgba(60,36,18,0.22)",
    label: "#3b2717",
    frame: "linear-gradient(135deg,#f5ebe0,#e3d0bb)",
    frameInk: "#5c3d2e",
    inside: "#fffcf7",
    flakes: ["#a47148", "#c89f73", "#7a4f30"],
  },
  {
    id: "lucky",
    nameKey: "scratchStyle.lucky",
    coat: ["#b91c1c", "#ef4444", "#991b1b"],
    pattern: "coins",
    patternColor: "#fbbf24",
    label: "#fef3c7",
    frame: "linear-gradient(135deg,#fef3c7,#fcd34d)",
    frameInk: "#7f1d1d",
    inside: "#fffef5",
    flakes: ["#ef4444", "#fbbf24", "#b91c1c"],
  },
];

export const DEFAULT_SCRATCH_STYLE = "silver";
export const SCRATCH_STYLE_IDS = SCRATCH_STYLES.map((s) => s.id) as [string, ...string[]];
export const scratchStyle = (id: string | null | undefined): ScratchStyle =>
  SCRATCH_STYLES.find((s) => s.id === id) ?? SCRATCH_STYLES[0]!;

export const DEFAULT_SCRATCH_EXPIRY_HOURS = 12;
export const MAX_SCRATCH_EXPIRY_HOURS = 720;

/** Small seeded random, so a preview looks the same on every render. */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Paints the scratch-off layer: the style's colours, its pattern and the label.
 * Used for the real card and for the owner's previews.
 */
export function paintCoating(ctx: CanvasRenderingContext2D, w: number, h: number, style: ScratchStyle, label: string, seed = 7) {
  const rand = seeded(seed);
  const g = ctx.createLinearGradient(0, 0, w, h);
  style.coat.forEach((c, i) => g.addColorStop(i / Math.max(1, style.coat.length - 1), c));
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const unit = Math.max(4, Math.min(w, h) / 40);
  ctx.save();
  switch (style.pattern) {
    case "sparkle":
    case "glitter": {
      ctx.fillStyle = style.patternColor;
      const n = style.pattern === "glitter" ? (w * h) / 90 : (w * h) / 160;
      for (let i = 0; i < n; i++) {
        const s = rand() * (style.pattern === "glitter" ? 2.2 : 1.6) + 0.4;
        ctx.globalAlpha = 0.3 + rand() * 0.7;
        ctx.fillRect(rand() * w, rand() * h, s, s);
      }
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 6; i++) star(ctx, rand() * w, rand() * h, unit * (0.6 + rand()));
      break;
    }
    case "dots": {
      ctx.fillStyle = style.patternColor;
      const step = unit * 2.4;
      for (let y = step / 2; y < h; y += step)
        for (let x = (Math.round(y / step) % 2 ? step / 2 : 0) + step / 4; x < w; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, unit * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    }
    case "holo": {
      ctx.globalAlpha = 0.35;
      for (let i = -h; i < w; i += unit * 3) {
        const lg = ctx.createLinearGradient(i, 0, i + h, h);
        lg.addColorStop(0, "rgba(255,255,255,0)");
        lg.addColorStop(0.5, "rgba(255,255,255,0.9)");
        lg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.strokeStyle = lg;
        ctx.lineWidth = unit * 0.7;
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = style.patternColor;
      for (let i = 0; i < 10; i++) star(ctx, rand() * w, rand() * h, unit * (0.4 + rand() * 0.8));
      break;
    }
    case "confetti": {
      const colors = [style.patternColor, "#ffffff", "#34d399", "#60a5fa", "#fb7185"];
      for (let i = 0; i < (w * h) / 900; i++) {
        ctx.fillStyle = colors[Math.floor(rand() * colors.length)]!;
        ctx.globalAlpha = 0.8;
        ctx.save();
        ctx.translate(rand() * w, rand() * h);
        ctx.rotate(rand() * Math.PI);
        ctx.fillRect(-unit * 0.5, -unit * 0.18, unit, unit * 0.36);
        ctx.restore();
      }
      break;
    }
    case "rangoli": {
      ctx.fillStyle = style.patternColor;
      const step = unit * 9;
      for (let cy = step / 2; cy < h + step; cy += step)
        for (let cx = (Math.round(cy / step) % 2 ? step / 2 : 0); cx < w + step; cx += step) {
          for (let ring = 1; ring <= 3; ring++) {
            const r = ring * unit * 1.25;
            const count = ring * 8;
            for (let k = 0; k < count; k++) {
              const a = (Math.PI * 2 * k) / count;
              ctx.beginPath();
              ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, unit * (0.32 - ring * 0.05), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      break;
    }
    case "stars": {
      ctx.fillStyle = style.patternColor;
      for (let i = 0; i < (w * h) / 220; i++) {
        ctx.globalAlpha = 0.2 + rand() * 0.8;
        ctx.fillRect(rand() * w, rand() * h, 1.2, 1.2);
      }
      ctx.globalAlpha = 0.9;
      for (let i = 0; i < 9; i++) star(ctx, rand() * w, rand() * h, unit * (0.5 + rand() * 0.9));
      break;
    }
    case "waves": {
      ctx.strokeStyle = style.patternColor;
      ctx.lineWidth = unit * 0.45;
      for (let y = -unit * 2; y < h + unit * 4; y += unit * 3) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) ctx.lineTo(x, y + Math.sin(x / (unit * 3)) * unit);
        ctx.stroke();
      }
      break;
    }
    case "grain": {
      ctx.fillStyle = style.patternColor;
      for (let i = 0; i < (w * h) / 25; i++) ctx.fillRect(rand() * w, rand() * h, 1, 1 + rand() * 2);
      ctx.strokeStyle = style.patternColor;
      ctx.lineWidth = 1;
      for (let i = 0; i < 18; i++) {
        const y = rand() * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w / 3, y + unit * (rand() - 0.5) * 4, (2 * w) / 3, y + unit * (rand() - 0.5) * 4, w, y);
        ctx.stroke();
      }
      break;
    }
    case "coins": {
      for (let i = 0; i < 16; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = unit * (1.2 + rand() * 1.1);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = style.patternColor;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();

  // Label in a soft pill in the middle.
  const size = Math.max(12, Math.min(22, w / 16));
  ctx.font = `700 ${size}px system-ui, -apple-system, "Noto Sans Gujarati", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const tw = ctx.measureText(label).width;
  const pw = tw + size * 2.4;
  const ph = size * 2.3;
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = style.label === "#ffffff" || style.label.startsWith("#f") || style.label.startsWith("#e") ? "#000000" : "#ffffff";
  ctx.beginPath();
  ctx.roundRect(w / 2 - pw / 2, h / 2 - ph / 2, pw, ph, ph / 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = style.label;
  ctx.fillText(label, w / 2, h / 2 + 1);
  // Little sparkles either side of the label.
  ctx.globalAlpha = 0.9;
  star(ctx, w / 2 - pw / 2 - size * 0.9, h / 2, size * 0.42);
  star(ctx, w / 2 + pw / 2 + size * 0.9, h / 2, size * 0.42);
  ctx.globalAlpha = 1;
}
