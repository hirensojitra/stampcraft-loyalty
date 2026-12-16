import { HttpError, handle } from "@/lib/http";

export const runtime = "nodejs";

/** Customers no longer send stamp requests: they show their PIN at the counter. */
export const POST = handle(async () => {
  throw new HttpError(410, "Show your PIN at the counter to get a stamp", "USE_PIN");
});
