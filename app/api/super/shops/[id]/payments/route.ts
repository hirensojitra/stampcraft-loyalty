import { z } from "zod";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireSuperAdmin } from "@/lib/auth";
import { logAction } from "@/lib/billing";
import { PAYMENT_METHODS, formatINR } from "@/lib/billing-shared";

export const runtime = "nodejs";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-16");
const schema = z.object({
  amount: z.number().int().min(1, "Enter the amount received").max(10_000_000),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(80).optional().default(""),
  paidAt: day,
  periodStart: day,
  periodEnd: day,
  note: z.string().trim().max(500).optional().default(""),
});

const start = (d: string) => new Date(`${d}T00:00:00+05:30`);
const end = (d: string) => new Date(`${d}T23:59:59+05:30`);

/** Records a payment and moves paid-until to the end of the period it covers. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const admin = await requireSuperAdmin();
  const body = await parseBody(req, schema);
  const shop = await prisma.shop.findUnique({ where: { id }, include: { plan: { select: { name: true } } } });
  if (!shop) throw new HttpError(404, "Shop not found", "NOT_FOUND");
  const periodStart = start(body.periodStart);
  const periodEnd = end(body.periodEnd);
  if (periodEnd <= periodStart) throw new HttpError(400, "The period must end after it starts", "VALIDATION");
  if (start(body.paidAt).getTime() > Date.now() + 24 * 3600 * 1000) throw new HttpError(400, "The payment date is in the future", "VALIDATION");

  const payment = await prisma.$transaction(async (tx) => {
    const p = await tx.payment.create({
      data: {
        shopId: id,
        planName: shop.plan?.name ?? null,
        amount: body.amount,
        method: body.method,
        reference: body.reference || null,
        paidAt: new Date(`${body.paidAt}T12:00:00+05:30`),
        periodStart,
        periodEnd,
        note: body.note || null,
        recordedById: admin.userId,
        recordedBy: admin.name,
      },
    });
    if (!shop.paidUntil || shop.paidUntil < periodEnd) {
      await tx.shop.update({ where: { id }, data: { paidUntil: periodEnd } });
    }
    return p;
  });
  await logAction(admin, "payment.record", `${shop.name}: recorded ${formatINR(body.amount)} by ${body.method}, paid to ${body.periodEnd} (receipt ${payment.receiptNo})`, id);
  return json({ id: payment.id, receiptNo: payment.receiptNo }, { status: 201 });
});
