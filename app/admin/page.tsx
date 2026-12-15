import { getAdminClaims } from "@/lib/auth";
import { LiveQueue } from "@/components/admin/live-queue";
import { CounterLookup } from "@/components/admin/counter-lookup";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const claims = await getAdminClaims();
  const isOwner = claims?.role === "SHOP_OWNER";
  const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;

  return (
    <div className={isOwner ? "grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]" : ""}>
      <LiveQueue vapidPublicKey={vapid} />
      {isOwner ? (
        <aside className="lg:sticky lg:top-32 lg:self-start">
          <CounterLookup />
        </aside>
      ) : null}
    </div>
  );
}
