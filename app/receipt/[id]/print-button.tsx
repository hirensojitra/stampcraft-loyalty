"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-white hover:bg-[#2a2a2e]"
    >
      <Printer className="size-4" aria-hidden />
      Print or save as PDF
    </button>
  );
}
