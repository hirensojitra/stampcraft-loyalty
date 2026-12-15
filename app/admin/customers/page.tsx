import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { CustomersCrm } from "@/components/admin/customers-crm";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const user = await requireOwner();
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId }, select: { name: true } });
  return <CustomersCrm shopName={shop.name} />;
}
