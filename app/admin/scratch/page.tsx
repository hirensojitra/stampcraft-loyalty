import { requireOwner } from "@/lib/auth";
import { scratchAdminView } from "@/lib/scratch-admin";
import { ScratchAdmin } from "@/components/admin/scratch-admin";

export const dynamic = "force-dynamic";

export default async function ScratchPage() {
  const user = await requireOwner();
  return <ScratchAdmin initial={await scratchAdminView(user.shopId)} />;
}
