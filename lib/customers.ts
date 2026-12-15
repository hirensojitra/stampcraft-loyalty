import type { Prisma } from "@prisma/client";

const FILTERS = ["all", "repeat", "new", "lapsed"] as const;
export type CustomerFilter = (typeof FILTERS)[number];

export function customerWhere(shopId: string, q: string, filter: CustomerFilter): Prisma.CustomerWhereInput {
  const where: Prisma.CustomerWhereInput = { shopId };
  const query = q.trim();
  if (query) {
    const digits = query.replace(/\D/g, "");
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      ...(digits.length >= 3 ? [{ phone: { contains: digits.slice(-10) } }] : []),
    ];
  }
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  if (filter === "repeat") where.totalVisits = { gte: 2 };
  if (filter === "new") where.createdAt = { gte: thirtyDaysAgo };
  if (filter === "lapsed") where.lastVisitAt = { lt: thirtyDaysAgo };
  return where;
}

export function parseFilter(value: string | null): CustomerFilter {
  return (FILTERS as readonly string[]).includes(value ?? "") ? (value as CustomerFilter) : "all";
}
