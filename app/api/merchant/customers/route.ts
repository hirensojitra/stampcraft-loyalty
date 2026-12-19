import { z } from "zod";
import { createCustomer } from "@/lib/new-customer";
import { prisma } from "@/lib/db";
import { HttpError, handle, json, parseBody } from "@/lib/http";
import { requireOwner, requireShopUser } from "@/lib/auth";
import { assertPhoneStampAllowed } from "@/lib/give-stamps";
import { nameSchema, phoneSchema } from "@/lib/validation";
import { customerWhere, parseFilter } from "@/lib/customers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

export const GET = handle(async (req: Request) => {
  const user = await requireOwner();
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const filter = parseFilter(url.searchParams.get("filter"));
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);

  const where = customerWhere(user.shopId, q, filter);
  const [total, customers] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({
      where,
      orderBy: [{ lastVisitAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { cards: { select: { offerId: true, currentStamps: true, completedCycles: true } } },
    }),
  ]);

  return json({
    total,
    page,
    pageSize: PAGE_SIZE,
    customers: customers.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      verified: Boolean(c.waVerifiedAt),
      totalVisits: c.totalVisits,
      lastVisitAt: c.lastVisitAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
      cards: c.cards,
    })),
  });
});

const createSchema = z.object({ name: nameSchema, phone: phoneSchema });

/** Counter entry for a customer without a smartphone scan (not WhatsApp-verified). */
export const POST = handle(async (req: Request) => {
  const user = await requireShopUser();
  // Staff may add a customer at the counter when the owner lets them stamp by number.
  await assertPhoneStampAllowed(user);
  const { name, phone } = await parseBody(req, createSchema);
  const existing = await prisma.customer.findUnique({ where: { shopId_phone: { shopId: user.shopId, phone } } });
  if (existing) throw new HttpError(409, "A customer with this number already exists", "EXISTS");
  const customer = await createCustomer(user.shopId, { name, phone, waVerified: false });
  return json({ id: customer.id }, { status: 201 });
});
