"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Download, FileDown, Lock, MessageCircle, Package, Sparkles } from "lucide-react";
import { contactWhatsApp } from "@/lib/contact";
import {
  BASIC_DESIGNS,
  FREE_DESIGNS,
  FREE_SIZES,
  PROMO_DESIGNS,
  PROMO_DESIGN_IDS,
  STANDEE_PAPER,
  isPromoDesign,
  STANDEE_SIZES,
  standeeLocked,
  type StandeeDesign,
  type StandeeSize,
} from "@/lib/standee";
import { useI18n } from "../i18n-provider";
import { Button, cx, useToast } from "../ui";
import { drawStandee } from "./standee-draw";

const SIZE_LABEL: Record<StandeeSize, string> = {
  A6: "A6",
  A5: "A5",
  A4: "A4",
  A3: "A3",
  SQUARE: "1080 × 1080",
  STICKER: "10 × 10 cm",
};

export function StandeeGenerator({
  slug,
  appUrl,
  name,
  nameGu,
  tagline,
  accent,
  pro: shopPro,
  admin = false,
}: {
  slug: string;
  appUrl: string | null;
  name: string;
  nameGu: string | null;
  tagline: string | null;
  accent: string;
  /** The plan includes premium designs and sizes. */
  pro: boolean;
  /** Platform admin view: every design and size is open, and the owner's upgrade and order prompts are hidden. */
  admin?: boolean;
}) {
  const pro = shopPro || admin;
  const { t, lang } = useI18n();
  const toast = useToast();
  const gu = lang === "gu" ? "font-gu" : "";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [design, setDesign] = useState<StandeeDesign>("classic");
  const [size, setSize] = useState<StandeeSize>("A5");
  const locked = standeeLocked(pro, design, size);
  const [url, setUrl] = useState(appUrl ? `${appUrl.replace(/\/$/, "")}/s/${slug}` : "");
  const [busy, setBusy] = useState<"png" | "pdf" | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (!appUrl) setUrl(`${window.location.origin}/s/${slug}`);
  }, [appUrl, slug]);

  const content = { url, name, nameGu, tagline, accent };
  const render = useCallback(async () => {
    if (!canvasRef.current || !url) return;
    await drawStandee(canvasRef.current, { url, name, nameGu, tagline, accent, design, size, watermark: locked ? "PRO" : null });
  }, [url, name, nameGu, tagline, accent, design, size, locked]);

  useEffect(() => {
    void render();
  }, [render]);

  const fileBase = `standee-${slug}-${design}-${size.toLowerCase()}`;

  /** Counts towards the shop's setup checklist. */
  function markPrinted() {
    void fetch("/api/merchant/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step: "standee" }) }).catch(() => undefined);
  }

  async function downloadPng() {
    if (!canvasRef.current || locked) return;
    setBusy("png");
    try {
      await render();
      const blob = await new Promise<Blob | null>((resolve) => canvasRef.current!.toBlob(resolve, "image/png"));
      if (blob) saveBlob(blob, `${fileBase}.png`);
      markPrinted();
      setDownloaded(true);
    } finally {
      setBusy(null);
    }
  }

  async function downloadPdf() {
    if (!canvasRef.current || locked) return;
    setBusy("pdf");
    try {
      await render();
      const { PDFDocument } = await import("pdf-lib");
      const pdf = await PDFDocument.create();
      const paper = STANDEE_PAPER[size];
      const page = pdf.addPage([paper.ptW, paper.ptH]);
      const pngBytes = await fetch(canvasRef.current.toDataURL("image/png")).then((r) => r.arrayBuffer());
      const img = await pdf.embedPng(pngBytes);
      page.drawImage(img, { x: 0, y: 0, width: paper.ptW, height: paper.ptH });
      pdf.setTitle(`${name} QR standee`);
      const bytes = await pdf.save();
      saveBlob(new Blob([bytes as BlobPart], { type: "application/pdf" }), `${fileBase}.pdf`);
      markPrinted();
      setDownloaded(true);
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

  const designName = (d: StandeeDesign) =>
    isPromoDesign(d) ? PROMO_DESIGNS[d][lang === "gu" ? "gu" : "en"] : t(`standee.design.${d}` as "standee.design.classic");
  const unlockLink = contactWhatsApp(
    `Hi, I want premium QR standee designs for ${name} (${slug}).`,
  );
  const orderLink = contactWhatsApp(
    `Hi, I want a printed QR standee delivered for ${name} (${slug}). Design: ${designName(design)}, size: ${SIZE_LABEL[size]}.`,
  );

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_260px] xl:items-start">
      <div className="flex min-w-0 flex-col gap-5">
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
          <legend className={cx("mb-2 text-sm font-medium", gu)}>{t("standee.design")}</legend>
          {(
            [
              ["standee.groupSimple", BASIC_DESIGNS as readonly StandeeDesign[]],
              ["standee.groupPromo", PROMO_DESIGN_IDS as readonly StandeeDesign[]],
            ] as const
          ).map(([title, list]) => (
            <div key={title} className="mb-4 last:mb-0">
              <p className={cx("mb-2 text-xs font-semibold uppercase tracking-wide text-stone", gu)}>{t(title)}</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2" role="radiogroup" aria-label={t(title)}>
                {list.map((d) => (
                  <DesignThumb
                    key={d}
                    design={d}
                    label={designName(d)}
                    selected={design === d}
                    locked={!pro && !FREE_DESIGNS.includes(d)}
                    content={content}
                    onSelect={() => setDesign(d)}
                  />
                ))}
              </div>
            </div>
          ))}
        </fieldset>

        <fieldset>
          <legend className={cx("mb-2 text-sm font-medium", gu)}>{t("profile.size")}</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("profile.size")}>
            {STANDEE_SIZES.map((p) => {
              const lockedSize = !pro && !FREE_SIZES.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={size === p}
                  onClick={() => setSize(p)}
                  title={t(`standee.size.${p}` as "standee.size.A5")}
                  className={cx(
                    "num inline-flex h-11 items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-medium",
                    size === p ? "border-ink bg-ink text-white" : "border-line bg-card hover:border-line-strong",
                  )}
                >
                  {SIZE_LABEL[p]}
                  {lockedSize ? <Lock className="size-3 opacity-70" aria-label="Pro" /> : null}
                </button>
              );
            })}
          </div>
          <p className={cx("mt-2 text-xs text-stone", gu)}>{t(`standee.size.${size}` as "standee.size.A5")}</p>
        </fieldset>

        {locked ? (
          <div className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-accent/[0.06] p-4">
            <p className={cx("flex items-center gap-2 text-[15px] font-semibold", gu)}>
              <Sparkles className="size-4 text-accent" aria-hidden />
              {t("standee.proTitle")}
            </p>
            <p className={cx("text-sm text-stone", gu)}>{t("standee.proHint")}</p>
            <a
              href={unlockLink}
              target="_blank"
              rel="noopener noreferrer"
              className={cx("inline-flex h-11 items-center justify-center gap-2 self-start rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink", gu)}
            >
              <MessageCircle className="size-4" aria-hidden />
              {t("standee.getPro")}
            </a>
          </div>
        ) : (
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
        )}

        {admin ? null : (
        <div className={cx("flex items-start gap-3 rounded-xl border px-4 py-3", downloaded ? "border-accent/40 bg-card" : "border-line bg-paper")}>
          <Package className="mt-0.5 size-5 shrink-0 text-stone" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className={cx("text-[15px] font-medium", gu)}>{t(downloaded ? "standee.orderAfter" : "standee.orderTitle")}</p>
            <p className={cx("text-sm text-stone", gu)}>{t("standee.orderHint")}</p>
            <a
              href={orderLink}
              target="_blank"
              rel="noopener noreferrer"
              className={cx("mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-accent underline-offset-4 hover:underline", gu)}
            >
              <MessageCircle className="size-4" aria-hidden />
              {t("standee.order")}
            </a>
          </div>
        </div>
        )}
      </div>

      <canvas
        ref={canvasRef}
        className="w-full max-w-[260px] order-first justify-self-center rounded-md border border-line bg-paper shadow-[0_14px_30px_-22px_rgba(24,24,27,0.5)] xl:order-none xl:sticky xl:top-10"
        aria-label="QR standee preview"
      />
    </div>
  );
}

/** A small live preview of one design, drawn with the shop's own name and colour. */
function DesignThumb({
  design,
  label,
  selected,
  locked,
  content,
  onSelect,
}: {
  design: StandeeDesign;
  label: string;
  selected: boolean;
  locked: boolean;
  content: { url: string; name: string; nameGu: string | null; tagline: string | null; accent: string };
  onSelect: () => void;
}) {
  const { lang } = useI18n();
  const ref = useRef<HTMLCanvasElement>(null);
  const { url, name, nameGu, tagline, accent } = content;

  useEffect(() => {
    if (!ref.current || !url) return;
    void drawStandee(ref.current, { url, name, nameGu, tagline, accent, design, size: "A5", scale: 0.2 });
  }, [url, name, nameGu, tagline, accent, design]);

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cx(
        "relative flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-colors",
        selected ? "border-accent bg-accent/[0.07] ring-1 ring-accent" : "border-line bg-card hover:border-line-strong",
      )}
    >
      <canvas ref={ref} className="aspect-[1166/1654] w-full rounded-sm border border-line/70" aria-hidden />
      <span className={cx("w-full truncate text-center text-xs font-medium", lang === "gu" && "font-gu")}>{label}</span>
      {locked ? (
        <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-white">
          <Lock className="size-2.5" aria-hidden />
          Pro
        </span>
      ) : null}
    </button>
  );
}
