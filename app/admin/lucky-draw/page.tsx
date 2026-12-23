import { requireOwner } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { luckyDrawAdminList } from "@/lib/lucky-draw";
import { LuckyDrawAdmin } from "@/components/admin/lucky-draw-admin";

export const dynamic = "force-dynamic";

export default async function LuckyDrawPage() {
  const user = await requireOwner();
  const [draws, shop] = await Promise.all([
    luckyDrawAdminList(user.shopId),
    prisma.shop.findUniqueOrThrow({
      where: { id: user.shopId },
      select: {
        luckyDrawAllowed: true,
        luckyDrawEnabled: true,
        stampEnabled: true,
        pinBillRequired: true,
        name: true,
        nameGu: true,
        slug: true,
        logoUrl: true,
        address: true,
        themeAccent: true,
      },
    }),
  ]);
  return (
    <LuckyDrawAdmin
      initial={draws}
      settings={{ allowed: shop.luckyDrawAllowed, enabled: shop.luckyDrawEnabled, stampEnabled: shop.stampEnabled, billRequired: shop.pinBillRequired }}
      shop={{ name: shop.name, nameGu: shop.nameGu, slug: shop.slug, logoUrl: shop.logoUrl, address: shop.address, accent: shop.themeAccent }}
    />
  );
}
