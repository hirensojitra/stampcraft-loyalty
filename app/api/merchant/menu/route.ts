import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { ownerMenu } from "@/lib/menu-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireOwner();
  return json({ sections: await ownerMenu(user.shopId) });
});
