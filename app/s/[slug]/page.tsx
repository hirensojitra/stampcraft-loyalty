import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { getCustomerSession } from "@/lib/auth";
import { buildCustomerView } from "@/lib/customer-view";
import { CustomerPortal } from "@/components/customer/portal";
import { ShopPaused } from "@/components/customer/shop-paused";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const shop = await prisma.shop.findUnique({ where: { slug }, select: { name: true, nameGu: true, tagline: true } });
  if (!shop) return { title: "Shop not found" };
  return {
    title: `${shop.nameGu ?? shop.name} loyalty card`,
    description: shop.tagline ?? `Collect loyalty stamps at ${shop.name}`,
    manifest: `/s/${slug}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: shop.name, statusBarStyle: "default" },
  };
}

export default async function ShopPage({ params }: Props) {
  const { slug } = await params;
  const session = await getCustomerSession();
  try {
    const view = await buildCustomerView(slug, session);
    return <CustomerPortal initialView={view} />;
  } catch (err) {
    if (err instanceof HttpError && err.code === "NOT_FOUND") notFound();
    if (err instanceof HttpError && err.code === "SHOP_INACTIVE") return <ShopPaused />;
    throw err;
  }
}
