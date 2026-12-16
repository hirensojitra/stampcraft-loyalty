import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { OffersBuilder } from "@/components/admin/offers-builder";

export const dynamic = "force-dynamic";

export default async function OffersPage() {
  const user = await requireOwner();
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId }, select: { themeAccent: true, cooldownHours: true } });
  return <OffersBuilder initialAccent={shop.themeAccent} shopCooldownHours={shop.cooldownHours} />;
}
