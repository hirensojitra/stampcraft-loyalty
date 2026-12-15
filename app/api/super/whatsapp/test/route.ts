import { z } from "zod";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { rateLimit } from "@/lib/redis";
import { phoneSchema } from "@/lib/validation";
import { WaSendError, sendTestMessage } from "@/lib/whatsapp";

export const runtime = "nodejs";

const schema = z.object({ phone: phoneSchema, kind: z.enum(["otp", "reward"]) });

export const POST = handle(async (req: Request) => {
  const user = await requireSuperAdmin();
  const { phone, kind } = await parseBody(req, schema);
  if (await rateLimit(`wa:test:${user.userId}`, 10, 600)) {
    throw new HttpError(429, "Too many test messages. Try again in a few minutes.", "RATE_LIMIT");
  }
  try {
    const status = await sendTestMessage(phone, kind);
    return json({ ok: true, status });
  } catch (err) {
    if (err instanceof WaSendError) throw new HttpError(502, err.message, "SEND_FAILED");
    throw err;
  }
});
