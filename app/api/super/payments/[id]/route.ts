import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction, recomputePaidUntil } from "@/lib/billing";
import { formatINR } from "@/lib/billing-shared";

export const runtime = "nodejs";

/** Cancels a payment recorded by mistake. The receipt stays, marked cancelled. */
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, z.object({ void: z.literal(true), reason: z.string().trim().min(3, "Say why").max(200) }));
  const payment = await prisma.payment.findUnique({ where: { id }, include: { shop: { select: { name: true } } } });
  if (!payment) throw new HttpError(404, "Payment not found", "NOT_FOUND");
  if (payment.voidedAt) throw new HttpError(409, "This payment is already cancelled", "CONFLICT");
  await prisma.payment.update({ where: { id }, data: { voidedAt: new Date(), voidReason: body.reason } });
  await recomputePaidUntil(payment.shopId);
  await logAction(admin, "payment.void", `${payment.shop.name}: cancelled receipt ${payment.receiptNo} (${formatINR(payment.amount)}): ${body.reason}`, payment.shopId);
  return json({ ok: true });
});
