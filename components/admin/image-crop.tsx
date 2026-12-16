"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { uploadImage } from "@/lib/api-client";
import { IMAGE_KINDS, imageAspect, type CropRect, type ImageKind } from "@/lib/image-kinds";
import { useI18n } from "../i18n-provider";
import { Button, Sheet, cx } from "../ui";

const MAX_ZOOM = 4;

interface View {
  zoom: number;
  /** Top-left of the photo relative to the frame, in screen pixels. */
  x: number;
  y: number;
}

/**
 * Drag and zoom a photo inside a frame of the exact shape it will be saved at.
 * Works with mouse, touch (one finger drags, two fingers pinch), wheel and keyboard.
 */
function Cropper({
  src,
  aspect,
  round,
  onChange,
}: {
  src: string;
  aspect: number;
  round: boolean;
  onChange: (crop: CropRect | null) => void;
}) {
  const { t } = useI18n();
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameW, setFrameW] = useState(0);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  const frameH = frameW / aspect;
  const baseScale = natural ? Math.max(frameW / natural.w, frameH / natural.h) : 1;

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFrameW(el.clientWidth));
    ro.observe(el);
    setFrameW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  /** Keeps the photo covering the whole frame. */
  const clamp = useCallback(
    (v: View): View => {
      if (!natural) return v;
      const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom));
      const w = natural.w * baseScale * zoom;
      const h = natural.h * baseScale * zoom;
      return {
        zoom,
        x: Math.min(0, Math.max(frameW - w, v.x)),
        y: Math.min(0, Math.max(frameH - h, v.y)),
      };
    },
    [natural, baseScale, frameW, frameH],
  );

  // Start centred whenever the photo or frame size is known.
  useEffect(() => {
    if (!natural || !frameW) return;
    const w = natural.w * baseScale;
    const h = natural.h * baseScale;
    setView({ zoom: 1, x: (frameW - w) / 2, y: (frameH - h) / 2 });
  }, [natural, frameW, frameH, baseScale]);

  useEffect(() => {
    if (!natural || !frameW) return onChange(null);
    const s = baseScale * view.zoom;
    onChange({ x: -view.x / s, y: -view.y / s, width: frameW / s, height: frameH / s });
  }, [view, natural, frameW, frameH, baseScale, onChange]);

  /** Zoom keeping the given frame point still. */
  const zoomAt = useCallback(
    (nextZoom: number, px = frameW / 2, py = frameH / 2) =>
      setView((v) => {
        const z = Math.min(MAX_ZOOM, Math.max(1, nextZoom));
        const k = z / v.zoom;
        return clamp({ zoom: z, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
      }),
    [clamp, frameW, frameH],
  );

  function onPointerDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y), zoom: view.zoom };
    }
  }
  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const rect = frameRef.current!.getBoundingClientRect();
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      zoomAt(pinch.current.zoom * (dist / pinch.current.dist), (a!.x + b!.x) / 2 - rect.left, (a!.y + b!.y) / 2 - rect.top);
      return;
    }
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    setView((v) => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
  }
  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  }

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      setView((v) => {
        const z = Math.min(MAX_ZOOM, Math.max(1, v.zoom * Math.exp(-e.deltaY * 0.0015)));
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const k = z / v.zoom;
        return clamp({ zoom: z, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [clamp]);

  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.shiftKey ? 40 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key]!;
      setView((v) => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomAt(view.zoom * 1.15);
    } else if (e.key === "-") {
      e.preventDefault();
      zoomAt(view.zoom / 1.15);
    }
  }

  const imgW = natural ? natural.w * baseScale * view.zoom : 0;
  const imgH = natural ? natural.h * baseScale * view.zoom : 0;

  return (
    <div>
      <div
        ref={frameRef}
        role="application"
        aria-label={t("crop.frameLabel")}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:cursor-grabbing"
        style={{ height: frameH || undefined, aspectRatio: frameW ? undefined : String(aspect) }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
          style={{ width: imgW || undefined, height: imgH || undefined, transform: `translate(${view.x}px, ${view.y}px)`, opacity: natural ? 1 : 0 }}
        />
        {/* Guides: thirds, and a round mask for logos. */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {round ? (
            <div className="absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(24,24,27,0.45)]" />
          ) : null}
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
          <div className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/50" />
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => zoomAt(view.zoom / 1.2)}
          aria-label={t("crop.zoomOut")}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line hover:bg-black/[0.04]"
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={view.zoom}
          onChange={(e) => zoomAt(Number(e.target.value))}
          aria-label={t("crop.zoom")}
          className="h-10 min-w-0 flex-1 accent-[var(--accent,#18181b)]"
        />
        <button
          type="button"
          onClick={() => zoomAt(view.zoom * 1.2)}
          aria-label={t("crop.zoomIn")}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line hover:bg-black/[0.04]"
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/**
 * Pick → crop → upload. `start(file)` opens the crop sheet and resolves with the saved
 * image URL, or null when the owner cancels. Photos the browser cannot show (some
 * iPhone formats) skip the crop and are centred by the server.
 */
export function useCroppedUpload(kind: ImageKind) {
  const { t, lang } = useI18n();
  const gu = lang === "gu" ? "font-gu" : "";
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const crop = useRef<CropRect | null>(null);
  const pending = useRef<{ resolve: (url: string | null) => void; reject: (err: unknown) => void } | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    setUnreadable(false);
    const probe = new Image();
    probe.onerror = () => setUnreadable(true);
    probe.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const close = useCallback((result: string | null) => {
    pending.current?.resolve(result);
    pending.current = null;
    setFile(null);
    setSrc(null);
    crop.current = null;
  }, []);

  const start = useCallback(
    (f: File) =>
      new Promise<string | null>((resolve, reject) => {
        pending.current = { resolve, reject };
        setFile(f);
      }),
    [],
  );

  async function confirm() {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImage(file, kind, unreadable ? null : crop.current);
      close(url);
    } catch (err) {
      pending.current?.reject(err);
      pending.current = null;
      setFile(null);
      setSrc(null);
    } finally {
      setBusy(false);
    }
  }

  const onCrop = useCallback((c: CropRect | null) => {
    crop.current = c;
  }, []);

  const preset = IMAGE_KINDS[kind];
  const element = (
    <Sheet open={Boolean(file)} onClose={() => !busy && close(null)} title={t(`crop.title.${kind}`)} closeLabel={t("common.close")}>
      <p className={cx("-mt-2 mb-4 text-sm leading-relaxed text-stone", gu)}>
        {unreadable ? t("crop.unreadable") : t("crop.hint")}
      </p>
      {src && !unreadable ? <Cropper src={src} aspect={imageAspect(kind)} round={kind === "logo"} onChange={onCrop} /> : null}
      <p className="num mt-2 text-center text-xs text-muted">
        {preset.width} × {preset.height}
      </p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="secondary" size="lg" onClick={() => close(null)} disabled={busy}>
          <span className={gu}>{t("common.cancel")}</span>
        </Button>
        <Button size="lg" loading={busy} onClick={() => void confirm()}>
          <span className={gu}>{t("crop.use")}</span>
        </Button>
      </div>
    </Sheet>
  );

  return { start, element };
}
