import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-[15px] font-semibold">StampCraft</p>
      <h1 className="mt-6 text-[34px] font-semibold leading-[1.15] tracking-tight text-ink">
        Paper-style loyalty cards for the shop around the corner.
      </h1>
      <p className="mt-4 max-w-md text-[17px] leading-relaxed text-stone">
        Customers scan the counter QR, verify once on WhatsApp, and collect a stamp every visit. You approve each one
        from your phone.
      </p>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/login"
          className="inline-flex h-12 items-center rounded-xl bg-ink px-5 text-[15px] font-medium text-white hover:bg-[#2a2a2e]"
        >
          Merchant sign in
        </Link>
        <Link
          href="/s/khodaldham-cover-house"
          className="inline-flex h-12 items-center rounded-xl border border-line bg-card px-5 text-[15px] font-medium hover:border-line-strong"
        >
          See a sample card
        </Link>
      </div>
    </main>
  );
}
