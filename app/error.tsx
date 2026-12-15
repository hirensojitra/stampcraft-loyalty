"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <div className="ticket px-6 py-8">
        <h1 className="text-xl font-semibold">This page couldn&apos;t load</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-stone">
          Check your connection and try again. If it keeps happening, ask the shop counter for help.
        </p>
        <p className="font-gu mt-2 text-[15px] leading-relaxed text-stone">પેજ લોડ થયું નથી. ફરી પ્રયાસ કરો.</p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex h-11 items-center rounded-xl bg-ink px-4 text-[15px] font-medium text-white"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
