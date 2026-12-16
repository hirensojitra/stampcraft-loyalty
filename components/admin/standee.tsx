"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Download, FileDown } from "lucide-react";
import QRCode from "qrcode";
import { useI18n } from "../i18n-provider";
import { Button, cx, useToast } from "../ui";

type Paper = "A5" | "A4";

// 200 dpi canvases; PDF points are 1/72 inch.
const PAPER: Record<Paper, { w: number; h: number; ptW: number; ptH: number }> = {
  A5: { w: 1166, h: 1654, ptW: 419.53, ptH: 595.28 },
  A4: { w: 1654, h: 2339, ptW: 595.28, ptH: 841.89 },
};

function cssFontFamily(variable: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value || fallback;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function drawStandee(
  canvas: HTMLCanvasElement,
  opts: { paper: Paper; url: string; name: string; nameGu: string | null; tagline: string | null; accent: string },
) {
  const { w, h } = PAPER[opts.paper];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const s = w / 1166; // scale relative to A5 layout

  const gu = cssFontFamily("--font-anek", "sans-serif");
  const latin = cssFontFamily("--font-inter", "sans-serif");
  await Promise.all([
    document.fonts.load(`700 ${64 * s}px ${gu}`, "ગુજરાતી"),
    document.fonts.load(`600 ${40 * s}px ${latin}`, "Scan"),
  ]).catch(() => undefined);

  // Paper
  ctx.fillStyle = "#FAF8F2";
  ctx.fillRect(0, 0, w, h);

  const margin = 90 * s;
  const inner = w - margin * 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Shop name: Gujarati first, English below
  let y = 170 * s;
  ctx.fillStyle = "#18181B";
  if (opts.nameGu) {
    ctx.font = `700 ${78 * s}px ${gu}`;
    for (const line of wrapLines(ctx, opts.nameGu, inner)) {
      ctx.fillText(line, w / 2, y);
      y += 92 * s;
    }
    ctx.font = `600 ${40 * s}px ${latin}`;
    ctx.fillStyle = "#57534E";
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
    ctx.fillStyle = "#57534E";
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
  const radius = 28 * s;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#E7E5E0";
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.roundRect(ticketX, ticketTop, ticketW, ticketH, radius);
  ctx.fill();
  ctx.stroke();

  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, opts.url, {
    width: Math.round(qrSize),
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#18181B", light: "#FFFFFF" },
  });
  const qrX = (w - qrSize) / 2;
  const qrY = ticketTop + 48 * s;
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  // Perforation with side notches
  const perfY = qrY + qrSize + 44 * s;
  ctx.save();
  ctx.setLineDash([14 * s, 10 * s]);
  ctx.strokeStyle = "#D6D3CC";
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(ticketX + 40 * s, perfY);
  ctx.lineTo(ticketX + ticketW - 40 * s, perfY);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#FAF8F2";
  for (const notchX of [ticketX, ticketX + ticketW]) {
    ctx.beginPath();
    ctx.arc(notchX, perfY, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Primary instruction (Gujarati) + English
  ctx.fillStyle = "#18181B";
  ctx.font = `700 ${54 * s}px ${gu}`;
  ctx.fillText("સ્કેન કરો અને સ્ટેમ્પ મેળવો", w / 2, perfY + 92 * s);
  ctx.font = `500 ${32 * s}px ${latin}`;
  ctx.fillStyle = "#57534E";
  ctx.fillText("Scan to collect your loyalty stamp", w / 2, perfY + 148 * s);

  // Accent seal pressed onto the ticket corner — the one bold mark on the page.
  ctx.save();
  ctx.translate(ticketX + ticketW - 40 * s, ticketTop + 20 * s);
  ctx.rotate((-12 * Math.PI) / 180);
  const sealR = 74 * s;
  ctx.fillStyle = opts.accent;
  ctx.beginPath();
  ctx.arc(0, 0, sealR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 4 * s;
  ctx.setLineDash([9 * s, 7 * s]);
  ctx.beginPath();
  ctx.arc(0, 0, sealR * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 11 * s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-sealR * 0.34, 0);
  ctx.lineTo(-sealR * 0.08, sealR * 0.27);
  ctx.lineTo(sealR * 0.38, -sealR * 0.26);
  ctx.stroke();
  ctx.restore();

  // Steps (a real sequence, so numbered)
  const steps: [string, string][] = [
    ["QR કોડ સ્કેન કરો", "Scan the QR code"],
    ["એક વાર WhatsApp પર વેરિફાય કરો", "Verify once on WhatsApp"],
    ["કાઉન્ટર પર સ્ક્રીન બતાવો", "Show your screen at the counter"],
  ];
  let sy = ticketTop + ticketH + 100 * s;
  const stepX = ticketX + 10 * s;
  ctx.textAlign = "left";
  steps.forEach(([g, e], i) => {
    ctx.fillStyle = opts.accent;
    ctx.beginPath();
    ctx.arc(stepX + 26 * s, sy - 14 * s, 26 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 ${28 * s}px ${latin}`;
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), stepX + 26 * s, sy - 4 * s);
    ctx.textAlign = "left";
    ctx.fillStyle = "#18181B";
    ctx.font = `600 ${36 * s}px ${gu}`;
    ctx.fillText(g, stepX + 76 * s, sy - 6 * s);
    ctx.fillStyle = "#57534E";
    ctx.font = `400 ${26 * s}px ${latin}`;
    ctx.fillText(e, stepX + 76 * s, sy + 32 * s);
    sy += 100 * s;
  });

  // Footer link
  ctx.textAlign = "center";
  ctx.fillStyle = "#8A847D";
  ctx.font = `400 ${24 * s}px ${latin}`;
  ctx.fillText(opts.url.replace(/^https?:\/\//, ""), w / 2, Math.max(h - 56 * s, sy + 10 * s));
}

export function StandeeGenerator({
  slug,
  appUrl,
  name,
  nameGu,
  tagline,
  accent,
}: {
  slug: string;
  appUrl: string | null;
  name: string;
  nameGu: string | null;
  tagline: string | null;
  accent: string;
}) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [paper, setPaper] = useState<Paper>("A5");
  const [url, setUrl] = useState(appUrl ? `${appUrl.replace(/\/$/, "")}/s/${slug}` : "");
  const [busy, setBusy] = useState<"png" | "pdf" | null>(null);

  useEffect(() => {
    if (!appUrl) setUrl(`${window.location.origin}/s/${slug}`);
  }, [appUrl, slug]);

  const render = useCallback(async () => {
    if (!canvasRef.current || !url) return;
    await drawStandee(canvasRef.current, { paper, url, name, nameGu, tagline, accent });
  }, [paper, url, name, nameGu, tagline, accent]);

  useEffect(() => {
    void render();
  }, [render]);

  const fileBase = `standee-${slug}-${paper}`;

  /** Counts towards the shop's setup checklist. */
  function markPrinted() {
    void fetch("/api/merchant/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step: "standee" }) }).catch(() => undefined);
  }

  async function downloadPng() {
    if (!canvasRef.current) return;
    setBusy("png");
    try {
      await render();
      const blob = await new Promise<Blob | null>((resolve) => canvasRef.current!.toBlob(resolve, "image/png"));
      if (blob) saveBlob(blob, `${fileBase}.png`);
      markPrinted();
    } finally {
      setBusy(null);
    }
  }

  async function downloadPdf() {
    if (!canvasRef.current) return;
    setBusy("pdf");
    try {
      await render();
      const { PDFDocument } = await import("pdf-lib");
      const pdf = await PDFDocument.create();
      const size = PAPER[paper];
      const page = pdf.addPage([size.ptW, size.ptH]);
      const pngBytes = await fetch(canvasRef.current.toDataURL("image/png")).then((r) => r.arrayBuffer());
      const img = await pdf.embedPng(pngBytes);
      page.drawImage(img, { x: 0, y: 0, width: size.ptW, height: size.ptH });
      pdf.setTitle(`${name} QR standee`);
      const bytes = await pdf.save();
      saveBlob(new Blob([bytes as BlobPart], { type: "application/pdf" }), `${fileBase}.pdf`);
      markPrinted();
    } catch {
      toast(t("err.generic"), "error");
    } finally {
      setBusy(null);
    }
  }

  function saveBlob(blob: Blob, filename: string) {
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 2000);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      toast(t("profile.copied"), "success");
    } catch {
      toast(url);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_260px] md:items-start">
      <div className="flex flex-col gap-5">
        <p className={cx("text-[15px] leading-relaxed text-stone", gu)}>{t("profile.standeeHint")}</p>

        <div>
          <p className={cx("mb-2 text-sm font-medium", gu)}>{t("profile.link")}</p>
          <div className="flex gap-2">
            <code className="num flex h-11 min-w-0 flex-1 items-center overflow-x-auto whitespace-nowrap rounded-xl border border-line bg-paper px-3 text-sm">
              {url}
            </code>
            <Button variant="secondary" onClick={() => void copyLink()} aria-label={t("profile.copy")} className="shrink-0 px-3.5">
              <Copy className="size-4" aria-hidden />
            </Button>
          </div>
        </div>

        <fieldset>
          <legend className={cx("mb-2 text-sm font-medium", gu)}>{t("profile.size")}</legend>
          <div className="flex gap-2" role="radiogroup">
            {(["A5", "A4"] as Paper[]).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={paper === p}
                onClick={() => setPaper(p)}
                className={cx(
                  "num inline-flex h-11 min-w-16 items-center justify-center rounded-full border px-4 text-sm font-medium",
                  paper === p ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-line-strong",
                )}
              >
                {p}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void downloadPdf()} loading={busy === "pdf"} disabled={Boolean(busy)}>
            <FileDown className="size-4" aria-hidden />
            <span className={gu}>{t("profile.downloadPdf")}</span>
          </Button>
          <Button variant="secondary" onClick={() => void downloadPng()} loading={busy === "png"} disabled={Boolean(busy)}>
            <Download className="size-4" aria-hidden />
            <span className={gu}>{t("profile.downloadPng")}</span>
          </Button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        className="w-full max-w-[260px] justify-self-center rounded-md border border-line bg-paper shadow-[0_14px_30px_-22px_rgba(24,24,27,0.5)]"
        aria-label="QR standee preview"
      />
    </div>
  );
}
