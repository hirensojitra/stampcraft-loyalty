import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { shopSubscription } from "@/lib/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireOwner();
  const [subscription, payments] = await Promise.all([
    shopSubscription(user.shopId),
    prisma.payment.findMany({
      where: { shopId: user.shopId, voidedAt: null },
      orderBy: { paidAt: "desc" },
      take: 24,
      select: { id: true, receiptNo: true, amount: true, method: true, paidAt: true, periodStart: true, periodEnd: true, planName: true },
    }),
  ]);
  return json({ subscription, payments });
});
