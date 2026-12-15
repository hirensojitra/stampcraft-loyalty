import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { expireStale } from "@/lib/stamps";
import { queueInclude, toQueueItem } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireShopUser();
  await expireStale({ shopId: user.shopId });
  const pending = await prisma.stampRequest.findMany({
    where: { shopId: user.shopId, status: "PENDING" },
    include: queueInclude,
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  return json({ requests: pending.map(toQueueItem) });
});
