import "server-only";
import { createSubscriber, redis } from "./redis";
import type { RealtimeEvent } from "./types";

export const channels = {
  shop: (shopId: string) => `sc:shop:${shopId}`,
  customer: (phone: string) => `sc:cust:${phone}`,
};

export async function publish(channel: string, event: RealtimeEvent): Promise<void> {
  try {
    await redis.publish(channel, JSON.stringify(event));
  } catch (err) {
    console.error("[realtime] publish failed", err);
  }
}

const HEARTBEAT_MS = 20_000;

/**
 * Opens a Server-Sent Events stream fed by a Redis Pub/Sub channel.
 * One dedicated subscriber connection per open stream; torn down on client disconnect.
 */
export function sseResponse(req: Request, channel: string): Response {
  const encoder = new TextEncoder();
  const sub = createSubscriber();
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let closed = false;
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (heartbeat) clearInterval(heartbeat);
    sub
      .unsubscribe()
      .catch(() => undefined)
      .finally(() => sub.disconnect());
    try {
      controllerRef?.close();
    } catch {
      /* already closed */
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controllerRef = controller;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      sub.on("message", (_channel: string, message: string) => send(`data: ${message}\n\n`));
      req.signal.addEventListener("abort", cleanup);

      try {
        await sub.subscribe(channel);
      } catch (err) {
        console.error("[realtime] subscribe failed", err);
        send(`event: error\ndata: {}\n\n`);
        cleanup();
        return;
      }

      send(`retry: 3000\n\n`);
      send(`data: ${JSON.stringify({ type: "ready" } satisfies RealtimeEvent)}\n\n`);
      heartbeat = setInterval(() => send(`: ping\n\n`), HEARTBEAT_MS);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
