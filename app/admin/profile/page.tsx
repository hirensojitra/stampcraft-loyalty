import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { toPublicShop } from "@/lib/serialize";
import { ownerWhatsAppView } from "@/lib/whatsapp-owner";
import { ProfileForm } from "@/components/admin/profile-form";
import { ModuleSwitches } from "@/components/admin/module-switches";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireOwner();
  const [shop, whatsapp] = await Promise.all([
    prisma.shop.findUniqueOrThrow({ where: { id: user.shopId } }),
    ownerWhatsAppView(user.shopId),
  ]);
  const modules = (
    <ModuleSwitches
      initial={{
        stampEnabled: shop.stampEnabled,
        scratchEnabled: shop.scratchEnabled,
        menuEnabled: shop.menuEnabled,
        luckyDrawEnabled: shop.luckyDrawEnabled,
        scratchAllowed: shop.scratchAllowed,
        menuAllowed: shop.menuAllowed,
        luckyDrawAllowed: shop.luckyDrawAllowed,
        winExpiryDays: shop.winExpiryDays,
      }}
    />
  );
  return <ProfileForm initialShop={toPublicShop(shop)} appUrl={process.env.APP_URL || null} initialWhatsApp={whatsapp} modules={modules} standeePro={shop.standeeProAllowed} />;
}
