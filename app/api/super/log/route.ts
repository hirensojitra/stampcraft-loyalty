import { prisma } from "@/lib/db";
import { handle, json } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireSuperAdmin();
  const [actions, shops] = await Promise.all([
    prisma.adminAction.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.shop.findMany({ select: { id: true, name: true } }),
  ]);
  const names = new Map(shops.map((s) => [s.id, s.name]));
  return json({ actions: actions.map((a) => ({ ...a, shopName: a.shopId ? (names.get(a.shopId) ?? null) : null })) });
});
