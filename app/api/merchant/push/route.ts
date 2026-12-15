import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireShopUser } from "@/lib/auth";
import { pushEnabled } from "@/lib/push";

export const runtime = "nodejs";

const subscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

const unsubscribeSchema = z.object({ endpoint: z.string().url().max(1000) });

export const POST = handle(async (req: Request) => {
  const user = await requireShopUser();
  if (!pushEnabled()) throw new HttpError(503, "Push notifications are not configured", "PUSH_DISABLED");
  const { endpoint, keys } = await parseBody(req, subscribeSchema);
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, keys, userId: user.userId, shopId: user.shopId },
    update: { keys, userId: user.userId, shopId: user.shopId },
  });
  return json({ ok: true });
});

export const DELETE = handle(async (req: Request) => {
  const user = await requireShopUser();
  const { endpoint } = await parseBody(req, unsubscribeSchema);
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: user.userId } });
  return json({ ok: true });
});
