import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { toPublicShop } from "@/lib/serialize";
import { ProfileForm } from "@/components/admin/profile-form";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireOwner();
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId } });
  return <ProfileForm initialShop={toPublicShop(shop)} appUrl={process.env.APP_URL || null} />;
}
