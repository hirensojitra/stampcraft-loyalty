import { requireShopUser } from "@/lib/auth";
import { LiveQueue } from "@/components/admin/live-queue";
import { CounterLookup } from "@/components/admin/counter-lookup";
import { CounterOverview } from "@/components/admin/counter-overview";
import { SetupChecklist } from "@/components/account/account-notices";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const user = await requireShopUser();
  const isOwner = user.role === "SHOP_OWNER";
  const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;

  return (
    <>
      <CounterOverview userName={user.name} />
      {isOwner ? <SetupChecklist /> : null}
      <div className={isOwner ? "grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_340px]" : "min-w-0"}>
        <div className="min-w-0">
          <LiveQueue vapidPublicKey={vapid} />
        </div>
        {isOwner ? (
          <aside className="min-w-0 xl:sticky xl:top-10 xl:self-start">
            <CounterLookup />
          </aside>
        ) : null}
      </div>
    </>
  );
}
