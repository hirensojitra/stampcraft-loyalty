"use client";

import { useEffect, useRef } from "react";
import { paintCoating, scratchStyle } from "@/lib/scratch-styles";

/** A small, unscratched card in one of the scratch styles, for choosing a style. */
export function ScratchPreview({ styleId, label }: { styleId: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const style = scratchStyle(styleId);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    paintCoating(ctx, width, height, style, label, 11);
  }, [style, label]);
  return (
    <span className="block rounded-xl p-1.5" style={{ background: style.frame }}>
      <span className="relative block overflow-hidden rounded-lg" style={{ aspectRatio: "16 / 10", background: style.inside }}>
        <canvas ref={ref} aria-hidden className="absolute inset-0 size-full" />
      </span>
    </span>
  );
}
