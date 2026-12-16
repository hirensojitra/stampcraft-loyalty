import { requireShopUser } from "@/lib/auth";
import { Winners } from "@/components/admin/winners";

export const dynamic = "force-dynamic";

export default async function WinnersPage() {
  await requireShopUser();
  return <Winners />;
}
