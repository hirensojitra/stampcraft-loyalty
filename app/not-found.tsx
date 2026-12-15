import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <div className="ticket px-6 py-8">
        <h1 className="text-xl font-semibold">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-stone">
          The QR code may be old or the link mistyped. Ask at the shop counter for the current card.
        </p>
        <p className="font-gu mt-3 text-[15px] leading-relaxed text-stone">
          QR કોડ જૂનો હોઈ શકે. કૃપા કરી કાઉન્ટર પર નવું કાર્ડ પૂછો.
        </p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-xl border border-line px-4 text-[15px] font-medium">
          Go to home page
        </Link>
      </div>
    </main>
  );
}
