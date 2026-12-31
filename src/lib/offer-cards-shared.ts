import type { LucideIcon } from "lucide-react";
import {
  Award,
  Banknote,
  CircleDollarSign,
  Clock,
  Coins,
  Drumstick,
  Flame,
  Gift,
  Heart,
  Leaf,
  Percent,
  Rocket,
  Salad,
  Sparkle,
  Star,
  Tag,
  ThumbsUp,
  Timer,
  TrendingUp,
  Truck,
  Trophy,
  Wallet,
} from "lucide-react";

import type { FilterChipKey } from "./offer-cards-rows";

/**
 * Shared Offer Cards visuals — kept OUT of the "use server" actions file
 * (Next.js forbids non-async exports there).
 *
 * The catalog and the row-shaping rules (defaults, rename, hide, remove) live
 * in `offer-cards-rows.ts`: a pure module with no React/lucide imports, so the
 * node test runner can import it directly. They are re-exported here so every
 * existing `@/lib/offer-cards-shared` import keeps working.
 */
export {
  FILTER_CHIP_DEFAULTS,
  buildFilterChipRows,
  listedChips,
  availableChips,
} from "./offer-cards-rows";
export type {
  FilterChipKey,
  FilterChipRow,
  FilterChipOverride,
} from "./offer-cards-rows";

interface ChipVisual {
  circle: string;
  from: string;
  to: string;
  icon: LucideIcon;
}

/**
 * One distinct look per chip. Every chip has its own color pair and its own
 * icon, so no two chips ever look the same (no repeating colors or icons).
 * These are the same values the app uses for its chip rail.
 */
export const FILTER_CHIP_VISUALS: Record<FilterChipKey, ChipVisual> = {
  under_99: {
    circle: "#C31D4C",
    from: "#F5DBE2",
    to: "#E8A9BB",
    icon: Coins,
  },
  under_149: {
    circle: "#CF5930",
    from: "#FBF2EE",
    to: "#F4DAD1",
    icon: Banknote,
  },
  under_199: {
    circle: "#C3791D",
    from: "#F5EADB",
    to: "#E8CCA9",
    icon: Wallet,
  },
  under_299: {
    circle: "#5DCF30",
    from: "#F2FBEE",
    to: "#DBF4D1",
    icon: CircleDollarSign,
  },
  under_399: {
    circle: "#ADC31D",
    from: "#F2F5DB",
    to: "#E0E8A9",
    icon: Tag,
  },
  under_499: {
    circle: "#8BCF30",
    from: "#F6FBEE",
    to: "#E5F4D1",
    icon: Percent,
  },
  veg_only: {
    circle: "#1DC34F",
    from: "#DBF5E3",
    to: "#A9E8BC",
    icon: Salad,
  },
  non_veg: {
    circle: "#CF3036",
    from: "#FBEEEF",
    to: "#F4D1D3",
    icon: Drumstick,
  },
  vegan: {
    circle: "#1DC397",
    from: "#DBF5EE",
    to: "#A9E8D7",
    icon: Leaf,
  },
  ratings_4: {
    circle: "#CFB630",
    from: "#FBF9EE",
    to: "#F4EFD1",
    icon: Star,
  },
  ratings_4_5: {
    circle: "#1DC31F",
    from: "#DBF5DB",
    to: "#A9E8AA",
    icon: Sparkle,
  },
  best_sellers: {
    circle: "#30CFCC",
    from: "#EEFBFB",
    to: "#D1F4F4",
    icon: Trophy,
  },
  most_popular: {
    circle: "#1D9DC3",
    from: "#DBEFF5",
    to: "#A9DAE8",
    icon: ThumbsUp,
  },
  trending_now: {
    circle: "#3083CF",
    from: "#EEF5FB",
    to: "#D1E4F4",
    icon: TrendingUp,
  },
  customer_favorites: {
    circle: "#1D4AC3",
    from: "#DBE2F5",
    to: "#A9BAE8",
    icon: Heart,
  },
  highly_recommended: {
    circle: "#3034CF",
    from: "#EEEFFB",
    to: "#D1D2F4",
    icon: Award,
  },
  new_arrivals: {
    circle: "#431DC3",
    from: "#E1DBF5",
    to: "#B8A9E8",
    icon: Rocket,
  },
  under_15_min: {
    circle: "#7C30CF",
    from: "#F5EEFB",
    to: "#E2D1F4",
    icon: Timer,
  },
  under_30_min: {
    circle: "#951DC3",
    from: "#EEDBF5",
    to: "#D7A9E8",
    icon: Clock,
  },
  free_delivery: {
    circle: "#CA30CF",
    from: "#FBEEFB",
    to: "#F3D1F4",
    icon: Truck,
  },
  todays_deals: {
    circle: "#C31D9F",
    from: "#F5DBF0",
    to: "#E8A9DB",
    icon: Flame,
  },
  best_deals: {
    circle: "#CF3085",
    from: "#FBEEF5",
    to: "#F4D1E4",
    icon: Gift,
  },
};
