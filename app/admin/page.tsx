import { prisma } from "@/lib/db";
import { requireShopUser } from "@/lib/auth";
import { PinCounter } from "@/components/admin/pin-counter";
import { CounterLookup } from "@/components/admin/counter-lookup";
import { CounterOverview } from "@/components/admin/counter-overview";
import { SetupChecklist } from "@/components/account/account-notices";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const user = await requireShopUser();
  const isOwner = user.role === "SHOP_OWNER";
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId }, select: { phoneStampBy: true } });
  // "Customer without their phone": the owner always, staff when the owner allows it.
  const byPhone = isOwner || shop.phoneStampBy === "OWNER_AND_STAFF";

  return (
    <>
      <CounterOverview userName={user.name} />
      {isOwner ? <SetupChecklist /> : null}
      <div className={byPhone ? "grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_360px]" : "min-w-0"}>
        <div className="min-w-0">
          <PinCounter showPhoneHint={byPhone} />
        </div>
        {byPhone ? (
          <aside className="min-w-0 xl:sticky xl:top-10 xl:self-start">
            <CounterLookup />
          </aside>
        ) : null}
      </div>
    </>
  );
}
