import { ShopsList } from "@/components/super/shops-list";

export default function ShopsPage() {
  return <ShopsList appUrl={process.env.APP_URL || ""} />;
}
