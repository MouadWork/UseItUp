import {
  Apple,
  Beef,
  Carrot,
  CookingPot,
  Cookie,
  Croissant,
  CupSoda,
  Droplet,
  Egg,
  Fish,
  Milk,
  Package,
  ShoppingBasket,
  Snowflake,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { cn } from "../../lib/cn";
import type { FoodCategory } from "../../types/api";

export const CATEGORY_VISUALS: Record<FoodCategory, { icon: LucideIcon; tile: string }> = {
  fruits: { icon: Apple, tile: "bg-rose-50 text-rose-600 ring-rose-100" },
  vegetables: { icon: Carrot, tile: "bg-lime-50 text-lime-700 ring-lime-100" },
  dairy: { icon: Milk, tile: "bg-sky-50 text-sky-600 ring-sky-100" },
  meat: { icon: Beef, tile: "bg-red-50 text-red-600 ring-red-100" },
  fish: { icon: Fish, tile: "bg-cyan-50 text-cyan-700 ring-cyan-100" },
  eggs: { icon: Egg, tile: "bg-amber-50 text-amber-600 ring-amber-100" },
  bakery: { icon: Croissant, tile: "bg-orange-50 text-orange-600 ring-orange-100" },
  grains: { icon: Wheat, tile: "bg-yellow-50 text-yellow-700 ring-yellow-100" },
  canned: { icon: Package, tile: "bg-stone-100 text-stone-600 ring-stone-200" },
  frozen: { icon: Snowflake, tile: "bg-blue-50 text-blue-600 ring-blue-100" },
  snacks: { icon: Cookie, tile: "bg-fuchsia-50 text-fuchsia-600 ring-fuchsia-100" },
  beverages: { icon: CupSoda, tile: "bg-indigo-50 text-indigo-600 ring-indigo-100" },
  condiments: { icon: Droplet, tile: "bg-amber-50 text-amber-700 ring-amber-100" },
  prepared: { icon: CookingPot, tile: "bg-orange-50 text-orange-700 ring-orange-100" },
  other: { icon: ShoppingBasket, tile: "bg-slate-100 text-slate-600 ring-slate-200" },
};

interface CategoryIconProps {
  category: FoodCategory;
  imageUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZES = {
  sm: { box: "size-9 rounded-xl", icon: "size-4" },
  md: { box: "size-12 rounded-2xl", icon: "size-5" },
  lg: { box: "size-16 rounded-2xl", icon: "size-7" },
};

/** Product photo when available, otherwise a tinted category icon. */
export function CategoryIcon({ category, imageUrl, size = "md", className }: CategoryIconProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const { icon: Icon, tile } = CATEGORY_VISUALS[category];
  const s = SIZES[size];

  if (imageUrl && !imageFailed) {
    return (
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImageFailed(true)}
        className={cn("shrink-0 bg-white object-cover ring-1 ring-line", s.box, className)}
      />
    );
  }
  return (
    <span className={cn("grid shrink-0 place-items-center ring-1 ring-inset", tile, s.box, className)} aria-hidden>
      <Icon className={s.icon} />
    </span>
  );
}
