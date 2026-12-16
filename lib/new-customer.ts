import "server-only";
import { prisma } from "./db";

/**
 * Creates a shop's customer and starts their cards with each live offer's welcome stamps
 * (a head start that is always below the first reward). Returns the existing customer
 * if the phone is already known to the shop.
 */
export async function createCustomer(
  shopId: string,
  data: { name: string; phone: string; waVerified: boolean },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findUnique({ where: { shopId_phone: { shopId, phone: data.phone } } });
    if (existing) return existing;
    const customer = await tx.customer.create({
      data: { shopId, name: data.name, phone: data.phone, waVerifiedAt: data.waVerified ? new Date() : null },
    });
    const offers = await tx.offer.findMany({
      where: { shopId, isActive: true, welcomeStamps: { gt: 0 } },
      select: { id: true, welcomeStamps: true },
    });
    if (offers.length) {
      await tx.customerCard.createMany({
        data: offers.map((o) => ({ shopId, customerId: customer.id, offerId: o.id, currentStamps: o.welcomeStamps })),
      });
    }
    return customer;
  });
}
