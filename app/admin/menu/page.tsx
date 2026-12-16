import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { MenuEditor } from "@/components/admin/menu-editor";

export const dynamic = "force-dynamic";

export default async function MenuPage() {
  const user = await requireOwner();
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId }, select: { menuEnabled: true, menuAllowed: true } });
  return <MenuEditor enabled={shop.menuEnabled} allowed={shop.menuAllowed} />;
}
