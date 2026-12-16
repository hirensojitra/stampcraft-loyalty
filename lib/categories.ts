// Business categories: shared by server and client code.
import {
  Cake,
  Coffee,
  Dumbbell,
  Flower2,
  Gem,
  IceCreamCone,
  Pill,
  Scissors,
  Shirt,
  ShoppingBag,
  Smartphone,
  Store,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

export const CATEGORY_ICONS: Record<string, { label: string; Icon: LucideIcon }> = {
  store: { label: "Shop", Icon: Store },
  coffee: { label: "Cafe", Icon: Coffee },
  utensils: { label: "Restaurant", Icon: UtensilsCrossed },
  scissors: { label: "Salon", Icon: Scissors },
  cake: { label: "Bakery", Icon: Cake },
  bag: { label: "Retail", Icon: ShoppingBag },
  dumbbell: { label: "Gym", Icon: Dumbbell },
  icecream: { label: "Ice cream", Icon: IceCreamCone },
  shirt: { label: "Clothes", Icon: Shirt },
  phone: { label: "Mobile", Icon: Smartphone },
  pill: { label: "Medical", Icon: Pill },
  flower: { label: "Flowers", Icon: Flower2 },
  gem: { label: "Jewellery", Icon: Gem },
};

export const categoryIcon = (icon: string | null | undefined): LucideIcon => CATEGORY_ICONS[icon ?? ""]?.Icon ?? Store;

/** The starter list, added once. All of it can be edited or turned off. */
export const STARTER_CATEGORIES = [
  { name: "Cafe", nameGu: "કૅફે", slug: "cafe", icon: "coffee" },
  { name: "Restaurant", nameGu: "રેસ્ટોરન્ટ", slug: "restaurant", icon: "utensils" },
  { name: "Salon", nameGu: "સલૂન", slug: "salon", icon: "scissors" },
  { name: "Bakery", nameGu: "બેકરી", slug: "bakery", icon: "cake" },
  { name: "Retail", nameGu: "રિટેલ", slug: "retail", icon: "bag" },
  { name: "Gym", nameGu: "જિમ", slug: "gym", icon: "dumbbell" },
];

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
}

export interface CategoryRow {
  id: string;
  name: string;
  nameGu: string | null;
  slug: string;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
  shops: number;
}

/** A shop's category as shown in lists and on the customer page. */
export interface CategoryTag {
  id: string;
  name: string;
  nameGu: string | null;
  icon: string | null;
}
