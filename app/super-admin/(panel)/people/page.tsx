import { prisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { PeoplePage } from "@/components/super/people-page";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ shop?: string }> }) {
  const admin = await requireSuperAdmin();
  const { shop } = await searchParams;
  const shops = await prisma.shop.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  return <PeoplePage shops={shops} currentUserId={admin.userId} initialShop={shop ?? ""} />;
}
