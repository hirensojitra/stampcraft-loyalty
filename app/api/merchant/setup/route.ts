import { z } from "zod";
import { prisma } from "@/lib/db";
import { handle, json, parseBody } from "@/lib/http";
import { requireOwner } from "@/lib/auth";

export const runtime = "nodejs";

/** Marks setup steps the app can't see by itself, such as printing the standee. */
export const POST = handle(async (req: Request) => {
  const user = await requireOwner();
  const body = await parseBody(req, z.object({ step: z.enum(["standee"]) }));
  if (body.step === "standee") {
    await prisma.shop.updateMany({ where: { id: user.shopId, standeePrintedAt: null }, data: { standeePrintedAt: new Date() } });
  }
  return json({ ok: true });
});
