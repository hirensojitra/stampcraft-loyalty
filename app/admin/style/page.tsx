import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { toPublicOffer } from "@/lib/serialize";
import { effectiveSkin, normalizeAllowedSkins } from "@/lib/skins";
import { CardStyleStudio } from "@/components/admin/card-style-studio";

export const dynamic = "force-dynamic";

export default async function CardStylePage() {
  const user = await requireOwner();
  const shop = await prisma.shop.findUniqueOrThrow({
    where: { id: user.shopId },
    include: {
      offers: {
        where: { isActive: true },
        include: { rewards: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        take: 1,
      },
    },
  });

  return (
    <CardStyleStudio
      shop={{
        name: shop.name,
        nameGu: shop.nameGu,
        tagline: shop.tagline,
        logoUrl: shop.logoUrl,
        slug: shop.slug,
        themeAccent: shop.themeAccent,
      }}
      offer={shop.offers[0] ? toPublicOffer(shop.offers[0]) : null}
      current={effectiveSkin(shop.customerSkin, shop.allowedSkins)}
      allowed={normalizeAllowedSkins(shop.allowedSkins)}
    />
  );
}
