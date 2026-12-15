"use client";

import { Check } from "lucide-react";
import { cx } from "../ui";

// Grounded retail inks: terracotta, rust, forest, slate blue, ochre, maroon, charcoal.
export const ACCENT_SWATCHES = ["#C84B31", "#B5562A", "#1E6F50", "#1F4E79", "#8C6A12", "#7A2E3A", "#18181B"];

export function AccentPicker({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const upper = value.toUpperCase();
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-2">
      {ACCENT_SWATCHES.map((hex) => {
        const selected = upper === hex;
        return (
          <button
            key={hex}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={hex}
            onClick={() => onChange(hex)}
            className={cx(
              "inline-flex size-11 items-center justify-center rounded-full border-2 transition-transform",
              selected ? "border-ink" : "border-transparent hover:scale-105",
            )}
          >
            <span className="flex size-8 items-center justify-center rounded-full" style={{ background: hex }}>
              {selected ? <Check className="size-4 text-white" aria-hidden /> : null}
            </span>
          </button>
        );
      })}
      <label className="relative inline-flex h-11 items-center gap-2 rounded-full border border-line bg-card pl-2 pr-3 text-sm">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0"
          aria-label={`${label} (custom)`}
        />
        <span className="num text-stone">{upper}</span>
      </label>
    </div>
  );
}
