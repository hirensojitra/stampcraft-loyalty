import {
  Coffee,
  Crown,
  Gift,
  Heart,
  Printer,
  Shield,
  Smartphone,
  Stamp,
  Star,
  type LucideIcon,
  IceCreamCone,
} from "lucide-react";

export const STAMP_ICON_MAP: Record<string, LucideIcon> = {
  stamp: Stamp,
  star: Star,
  heart: Heart,
  smartphone: Smartphone,
  gift: Gift,
  crown: Crown,
  shield: Shield,
  printer: Printer,
  coffee: Coffee,
  icecream: IceCreamCone,
};

export function StampIcon({ name, className, strokeWidth = 1.75 }: { name: string; className?: string; strokeWidth?: number }) {
  const Icon = STAMP_ICON_MAP[name] ?? Stamp;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden />;
}
