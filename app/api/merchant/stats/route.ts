import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { startOfTodayInTz } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireOwner();
  const shopId = user.shopId;
  const today = startOfTodayInTz();

  const [todayScans, verifiedCustomers, visited, repeat, rewardsRedeemed] = await Promise.all([
    prisma.stampRequest.count({ where: { shopId, type: "STAMP", createdAt: { gte: today } } }),
    prisma.customer.count({ where: { shopId, waVerifiedAt: { not: null } } }),
    prisma.customer.count({ where: { shopId, totalVisits: { gte: 1 } } }),
    prisma.customer.count({ where: { shopId, totalVisits: { gte: 2 } } }),
    prisma.stampRequest.count({ where: { shopId, type: "REDEEM", status: "APPROVED" } }),
  ]);

  return json({
    todayScans,
    verifiedCustomers,
    repeatRate: visited ? Math.round((repeat / visited) * 1000) / 10 : 0,
    rewardsRedeemed,
  });
});
