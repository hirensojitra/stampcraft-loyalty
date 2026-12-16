import "server-only";
import { prisma } from "./db";
import { startOfMonthInTz } from "./time";
import { getWaConfig } from "./whatsapp";

/** Settings as super admin sees them: never the token itself, only whether one is saved. */
export async function whatsappSettingsView() {
  const c = await getWaConfig();
  return {
    source: c.source,
    mockMode: c.mockMode,
    graphVersion: c.graphVersion,
    phoneNumberId: c.phoneNumberId ?? "",
    businessAccountId: c.businessAccountId ?? "",
    tokenSet: Boolean(c.accessToken) || c.tokenUnreadable,
    tokenLast4: c.accessTokenLast4,
    tokenUnreadable: c.tokenUnreadable,
    otpTemplateName: c.otpTemplateName,
    otpLangEn: c.otpLangEn,
    otpLangGu: c.otpLangGu,
    otpTemplateNameGu: c.otpTemplateNameGu,
    rewardAlertsEnabled: c.rewardAlertsEnabled,
    rewardTemplateName: c.rewardTemplateName,
    rewardTemplateLang: c.rewardTemplateLang,
    updatedAt: c.updatedAt,
  };
}

export type WhatsAppSettingsView = Awaited<ReturnType<typeof whatsappSettingsView>>;

/** Message counts since the 1st of this month, platform-wide and per shop, plus recent failures. */
export async function whatsappUsage() {
  const since = startOfMonthInTz();
  const [byKind, byShop, failures, shops] = await Promise.all([
    prisma.whatsAppMessage.groupBy({ by: ["kind", "status"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
    prisma.whatsAppMessage.groupBy({
      by: ["shopId", "kind", "status"],
      where: { createdAt: { gte: since }, shopId: { not: null } },
      _count: { _all: true },
    }),
    prisma.whatsAppMessage.findMany({
      where: { status: "FAILED" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, kind: true, phoneLast4: true, error: true, createdAt: true, shop: { select: { name: true } } },
    }),
    prisma.shop.findMany({ select: { id: true, name: true } }),
  ]);

  const names = new Map(shops.map((s) => [s.id, s.name]));
  const perShop = new Map<string, { shopId: string; name: string; otp: number; reward: number; failed: number; limited: number }>();
  for (const row of byShop) {
    const id = row.shopId!;
    const entry = perShop.get(id) ?? { shopId: id, name: names.get(id) ?? "Deleted shop", otp: 0, reward: 0, failed: 0, limited: 0 };
    const n = row._count._all;
    if (row.status === "FAILED") entry.failed += n;
    else if (row.status === "LIMITED") entry.limited += n;
    else if (row.kind === "OTP") entry.otp += n;
    else if (row.kind === "REWARD") entry.reward += n;
    perShop.set(id, entry);
  }

  return {
    since: since.toISOString(),
    totals: byKind.map((r) => ({ kind: r.kind, status: r.status, count: r._count._all })),
    perShop: [...perShop.values()].sort((a, b) => b.otp + b.reward - (a.otp + a.reward)),
    recentFailures: failures.map((f) => ({
      id: f.id,
      kind: f.kind,
      shop: f.shop?.name ?? null,
      phoneLast4: f.phoneLast4,
      error: f.error,
      at: f.createdAt.toISOString(),
    })),
  };
}
