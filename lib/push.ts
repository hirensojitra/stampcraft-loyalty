import "server-only";
import webpush from "web-push";
import { prisma } from "./db";

let configured: boolean | null = null;

function ensureConfigured(): boolean {
  if (configured !== null) return configured;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    configured = false;
    return false;
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", publicKey, privateKey);
  configured = true;
  return true;
}

export function pushEnabled(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

interface PushKeys {
  p256dh: string;
  auth: string;
}

export interface ShopPushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  /** Present for counter requests: the service worker then offers Accept / Decline buttons. */
  requestId?: string;
  requestType?: "STAMP" | "REDEEM";
  customerName?: string;
}

/** Best-effort Web Push to every device subscribed for a shop. Stale endpoints are pruned. */
export async function notifyShop(shopId: string, payload: ShopPushPayload) {
  if (!ensureConfigured()) return;
  const subs = await prisma.pushSubscription.findMany({ where: { shopId } });
  const message = JSON.stringify(payload);

  await Promise.all(
    subs.map(async (sub) => {
      const keys = sub.keys as unknown as PushKeys;
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys }, message, { TTL: 600, urgency: "high" });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
        } else {
          console.error("[push] send failed", status ?? err);
        }
      }
    }),
  );
}
