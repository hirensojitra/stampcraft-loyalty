import { prisma } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { normalizeIndianPhone } from "@/lib/phone";
import { toCardState, toPublicOffer } from "@/lib/serialize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const user = await requireOwner();
  const phone = normalizeIndianPhone(new URL(req.url).searchParams.get("phone") ?? "");
  if (!phone) throw new HttpError(400, "Enter a valid 10-digit mobile number", "INVALID_PHONE");

  const [customer, offers] = await Promise.all([
    prisma.customer.findUnique({
      where: { shopId_phone: { shopId: user.shopId, phone } },
      include: { cards: true },
    }),
    prisma.offer.findMany({
      where: { shopId: user.shopId, isActive: true },
      include: { rewards: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  return json({
    phone,
    offers: offers.map(toPublicOffer),
    customer: customer
      ? {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          verified: Boolean(customer.waVerifiedAt),
          totalVisits: customer.totalVisits,
          lastVisitAt: customer.lastVisitAt?.toISOString() ?? null,
          cards: Object.fromEntries(customer.cards.map((c) => [c.offerId, toCardState(c)])),
        }
      : null,
  });
});
