import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { CONTACT } from "@/lib/contact";
import { METHOD_LABEL, formatINR } from "@/lib/billing-shared";
import { AccessBlocked } from "@/components/admin/access-blocked";
import { I18nProvider } from "@/components/i18n-provider";
import { ADMIN_LANG_COOKIE } from "@/lib/i18n";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Payment receipt | StampCraft", robots: { index: false } };
export const dynamic = "force-dynamic";

const day = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let user;
  try {
    user = await requireAdmin(["SUPER_ADMIN", "SHOP_OWNER"]);
  } catch {
    return (
      <I18nProvider initialLang="en" cookieName={ADMIN_LANG_COOKIE}>
        <AccessBlocked />
      </I18nProvider>
    );
  }
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: { shop: { select: { name: true, address: true, users: { where: { role: "SHOP_OWNER" }, select: { name: true, phone: true }, take: 1 } } } },
  });
  if (!payment || (user.role !== "SUPER_ADMIN" && payment.shopId !== user.shopId)) notFound();
  const owner = payment.shop.users[0];
  const rows: [string, string][] = [
    ["Receipt number", String(payment.receiptNo).padStart(5, "0")],
    ["Date paid", day(payment.paidAt)],
    ["Shop", payment.shop.name],
    ...(owner ? ([["Owner", `${owner.name} · +91 ${owner.phone}`]] as [string, string][]) : []),
    ...(payment.planName ? ([["Plan", payment.planName]] as [string, string][]) : []),
    ["Period", `${day(payment.periodStart)} to ${day(payment.periodEnd)}`],
    ["Paid by", METHOD_LABEL[payment.method] + (payment.reference ? ` · ${payment.reference}` : "")],
  ];

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-5 py-10 print:max-w-none print:p-0">
      <div className="mb-6 flex justify-end print:hidden">
        <PrintButton />
      </div>
      <article className="rounded-[var(--radius-ticket)] border border-line bg-card p-8 sm:p-10 print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <div>
            <p className="text-2xl font-semibold tracking-tight">StampCraft</p>
            <p className="mt-1 text-sm text-stone">
              {CONTACT.name} · <span className="num">{CONTACT.display}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold">Payment receipt</p>
            <p className="num mt-1 text-sm text-stone">No. {String(payment.receiptNo).padStart(5, "0")}</p>
          </div>
        </header>
        {payment.voidedAt ? (
          <p className="mt-6 rounded-xl border border-[#efcfca] bg-decline-soft px-4 py-3 text-sm font-medium text-decline">
            This payment was cancelled on {day(payment.voidedAt)}{payment.voidReason ? `: ${payment.voidReason}` : ""}.
          </p>
        ) : null}
        <dl className="mt-6 divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[180px_minmax(0,1fr)]">
              <dt className="text-sm text-stone">{k}</dt>
              <dd className="text-[15px]">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex items-baseline justify-between rounded-2xl bg-paper px-5 py-4">
          <span className="text-[15px] font-medium">Amount received</span>
          <span className="num text-2xl font-semibold">{formatINR(payment.amount)}</span>
        </div>
        {payment.note ? <p className="mt-6 whitespace-pre-line text-sm text-stone">{payment.note}</p> : null}
        <p className="mt-10 text-xs text-muted">This is a computer-generated receipt and needs no signature.</p>
      </article>
    </main>
  );
}
