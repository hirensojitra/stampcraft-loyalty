import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireSuperAdmin();
  const payments = await prisma.payment.findMany({
    orderBy: { paidAt: "desc" },
    take: 1000,
    include: { shop: { select: { id: true, name: true } } },
  });
  return json({ payments });
});
