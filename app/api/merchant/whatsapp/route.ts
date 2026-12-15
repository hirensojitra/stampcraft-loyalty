import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { ownerWhatsAppView } from "@/lib/whatsapp-owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const user = await requireOwner();
  return json(await ownerWhatsAppView(user.shopId));
});

const schema = z.object({ rewardAlertsEnabled: z.boolean() });

export const PATCH = handle(async (req: Request) => {
  const user = await requireOwner();
  const { rewardAlertsEnabled } = await parseBody(req, schema);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { id: user.shopId }, select: { waRewardAlertsAllowed: true } });
  if (rewardAlertsEnabled && !shop.waRewardAlertsAllowed) {
    throw new HttpError(403, "Reward alerts are turned off for this shop", "FORBIDDEN");
  }
  await prisma.shop.update({ where: { id: user.shopId }, data: { waRewardAlertsEnabled: rewardAlertsEnabled } });
  return json(await ownerWhatsAppView(user.shopId));
});
