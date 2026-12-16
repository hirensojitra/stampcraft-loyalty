import { ShopDetail } from "@/components/super/shop-detail";

export default async function ShopDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ShopDetail id={id} appUrl={process.env.APP_URL || ""} />;
}
