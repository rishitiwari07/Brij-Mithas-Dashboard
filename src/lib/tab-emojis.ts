/**
 * Deterministic, local icon suggestions for home hero tabs.
 * No AI/API — keyword match on the normalized tab name.
 *
 * Each option is either:
 *  - a plain emoji string ("🍴")
 *  - a Material icon token ("icon:restaurant_rounded") — Flutter renders
 *    Icons.<name>; dashboard maps token → lucide for preview.
 */

const M = (name: string) => `icon:${name}`;

const KEYWORD_OPTIONS: Array<{ keywords: string[]; options: string[] }> = [
  {
    keywords: ["restaurant", "food", "meal", "dining", "thali"],
    options: [
      M("restaurant_rounded"),
      M("restaurant_menu_rounded"),
      M("lunch_dining_rounded"),
      "🍴",
      "🍽️",
      "🥘",
      "🍛",
      "🍜",
      "🍲",
      "🥙",
      "🌯",
      "🍔",
      "🍕",
      "🍣",
      "🥗",
    ],
  },
  {
    keywords: ["breakfast", "morning", "brunch"],
    options: [
      M("free_breakfast_rounded"),
      M("brunch_dining_rounded"),
      M("egg_alt_rounded"),
      M("coffee_rounded"),
      "☕",
      "🍳",
      "🥞",
      "🥐",
      "🥖",
      "🍞",
      "🥓",
      "🥚",
      "🧇",
      "🍩",
      "🥪",
      "🫖",
    ],
  },
  {
    keywords: ["sweets", "sweet", "mithai", "dessert"],
    options: [
      M("cookie_rounded"),
      M("cake_rounded"),
      M("icecream_rounded"),
      M("bakery_dining_rounded"),
      "🍰",
      "🍩",
      "🍨",
      "🧁",
      "🍪",
      "🍮",
      "🍯",
      "🍬",
      "🍫",
      "🍡",
    ],
  },
  {
    keywords: ["pizza"],
    options: [
      M("local_pizza_rounded"),
      M("local_fire_department_rounded"),
      "🍕",
      "🍕‍🔥",
      "🧀",
      "🍅",
      "🥘",
      "🍽️",
      "🌶️",
      "🫓",
    ],
  },
  {
    keywords: ["burger", "fast food", "fries", "combo"],
    options: [
      M("lunch_dining_rounded"),
      M("fastfood_rounded"),
      "🍔",
      "🍟",
      "🌭",
      "🍕",
      "🥤",
      "🧀",
      "🥓",
      "🥒",
      "🍅",
      "🧅",
    ],
  },
  {
    keywords: ["drink", "drinks", "beverage", "juice", "shake", "cold", "lassi"],
    options: [
      M("local_cafe_rounded"),
      M("local_bar_rounded"),
      M("emoji_food_beverage_rounded"),
      "🥤",
      "🧋",
      "🍹",
      "🧃",
      "☕",
      "🍵",
      "🥥",
      "🥛",
      "🫗",
      "🧊",
    ],
  },
  {
    keywords: ["coffee", "tea", "chai", "latte", "espresso"],
    options: [
      M("coffee_rounded"),
      M("local_cafe_rounded"),
      M("emoji_food_beverage_rounded"),
      "☕",
      "🍵",
      "🧋",
      "🥤",
      "🫖",
      "🥛",
      "🍪",
      "🍫",
      "🌰",
    ],
  },
  {
    keywords: ["ice cream", "icecream", "kulfi", "frozen"],
    options: [
      M("icecream_rounded"),
      M("icecream_off_rounded"),
      "🍨",
      "🍦",
      "🍧",
      "🧁",
      "🍰",
      "🍩",
      "🍪",
      "🍫",
      "🍒",
      "🍓",
    ],
  },
  {
    keywords: ["cake", "pastry", "birthday"],
    options: [
      M("cake_rounded"),
      M("cake_outlined"),
      M("bakery_dining_rounded"),
      "🎂",
      "🍰",
      "🧁",
      "🍮",
      "🍪",
      "🍩",
      "🍫",
      "🍒",
      "🍓",
    ],
  },
  {
    keywords: ["chinese", "noodle", "noodles", "manchurian", "hakka", "asian"],
    options: [
      M("ramen_dining_rounded"),
      M("rice_bowl_rounded"),
      M("set_meal_rounded"),
      "🥢",
      "🍜",
      "🥡",
      "🍲",
      "🥘",
      "🍤",
      "🥬",
      "🧄",
      "🌶️",
      "🍚",
    ],
  },
  {
    keywords: ["bakery", "bread", "bun", "patisserie"],
    options: [
      M("bakery_dining_rounded"),
      M("brunch_dining_rounded"),
      "🥐",
      "🍞",
      "🥖",
      "🧁",
      "🍪",
      "🍰",
      "🍩",
      "🥨",
      "🥯",
      "🫓",
      "🍯",
    ],
  },
  {
    keywords: ["street", "chaat", "golgappa", "panipuri", "samosa", "tikki"],
    options: [
      M("streetview_rounded"),
      M("fastfood_rounded"),
      M("set_meal_rounded"),
      "🥘",
      "🍢",
      "🌶️",
      "🍽️",
      "🧆",
      "🫓",
      "🥔",
      "🧅",
      "🍋",
    ],
  },
  {
    keywords: ["biryani", "rice", "pulao", "fried rice"],
    options: [
      M("rice_bowl_rounded"),
      M("set_meal_rounded"),
      M("lunch_dining_rounded"),
      "🍛",
      "🍚",
      "🥘",
      "🍽️",
      "🧅",
      "🌶️",
      "🍗",
      "🥕",
      "🫑",
    ],
  },
  {
    keywords: ["south", "dosa", "idli", "vada", "filter coffee"],
    options: [
      M("brunch_dining_rounded"),
      M("egg_alt_rounded"),
      M("free_breakfast_rounded"),
      "🥞",
      "🍽️",
      "🍛",
      "☕",
      "🥥",
      "🥙",
      "🥔",
      "🌶️",
      "🧆",
    ],
  },
  {
    keywords: ["north", "paneer", "curry", "dal", "butter"],
    options: [
      M("soup_kitchen_rounded"),
      M("lunch_dining_rounded"),
      M("restaurant_rounded"),
      "🍲",
      "🍛",
      "🥘",
      "🍽️",
      "🧈",
      "🌶️",
      "🧅",
      "🍅",
      "🫑",
    ],
  },
  {
    keywords: ["salad", "healthy", "green", "fruit"],
    options: [
      M("nutrition_rounded"),
      M("eco_rounded"),
      "🥗",
      "🥦",
      "🍎",
      "🍇",
      "🥒",
      "🍅",
      "🥕",
      "🫑",
      "🥬",
      "🍓",
    ],
  },
  {
    keywords: ["momos", "dumpling", "steamed", "dim sum"],
    options: [
      M("set_meal_rounded"),
      M("ramen_dining_rounded"),
      "🥟",
      "🥡",
      "🍲",
      "🍽️",
      "🧄",
      "🌶️",
      "🥬",
      "🥩",
      "🍤",
      "🫚",
    ],
  },
  {
    keywords: ["roll", "wrap", "kathi", "shawarma", "frankie"],
    options: [
      M("fastfood_rounded"),
      M("lunch_dining_rounded"),
      "🌯",
      "🥙",
      "🌮",
      "🍽️",
      "🥩",
      "🥬",
      "🧅",
      "🥒",
      "🍅",
      "🧀",
    ],
  },
  {
    keywords: ["cookie", "biscuit", "rusk"],
    options: [
      M("cookie_rounded"),
      M("cookie_outline_rounded"),
      "🍪",
      "🧁",
      "🍰",
      "🍩",
      "🍫",
      "🌰",
      "🍯",
      "🥜",
      "🌾",
      "🍮",
    ],
  },
  {
    keywords: ["snack", "namkeen", "chips", "popcorn", "mixture"],
    options: [
      M("popcorn_rounded"),
      M("fastfood_rounded"),
      "🍿",
      "🥨",
      "🥜",
      "🧀",
      "🌶️",
      "🧂",
      "🫘",
      "🍪",
      "🍘",
      "🥗",
    ],
  },
  {
    keywords: ["grocery", "provision", "staple", "atta", "dal"],
    options: [
      M("local_grocery_store_rounded"),
      M("shopping_basket_rounded"),
      M("eco_rounded"),
      "🛒",
      "🌾",
      "🫘",
      "🍚",
      "🧂",
      "🫒",
      "🥜",
      "🍯",
      "🥛",
    ],
  },
  {
    keywords: ["egg", "anda", "omelette", "boiled"],
    options: [
      M("egg_alt_rounded"),
      M("egg_rounded"),
      M("brunch_dining_rounded"),
      "🍳",
      "🥚",
      "🥓",
      "🥖",
      "🧈",
      "🌶️",
      "🧅",
      "🍅",
      "🥬",
    ],
  },
  {
    keywords: ["chicken", "mutton", "meat", "kebab", "tandoor"],
    options: [
      M("outdoor_grill_rounded"),
      M("lunch_dining_rounded"),
      M("set_meal_rounded"),
      "🍗",
      "🍖",
      "🥩",
      "🍢",
      "🔥",
      "🌶️",
      "🧅",
      "🍋",
      "🥙",
    ],
  },
  {
    keywords: ["seafood", "fish", "prawn"],
    options: [
      M("set_meal_rounded"),
      M("lunch_dining_rounded"),
      "🐟",
      "🍤",
      "🦐",
      "🦑",
      "🍽️",
      "🍋",
      "🌶️",
      "🧄",
      "🥬",
      "🍚",
    ],
  },
  {
    keywords: ["sweet shop", "halwai", "barfi", "laddu", "gulab"],
    options: [
      M("cake_rounded"),
      M("cookie_rounded"),
      M("icecream_rounded"),
      "🍬",
      "🍰",
      "🍩",
      "🍮",
      "🍯",
      "🍫",
      "🍪",
      "🧁",
      "🍡",
    ],
  },
  {
    keywords: ["new", "fresh", "just", "hot"],
    options: [
      M("whatshot_rounded"),
      M("auto_awesome_rounded"),
      "✨",
      "🔥",
      "🆕",
      "🍽️",
      "🥘",
      "🍜",
      "☕",
      "🍰",
      "🥗",
      "🍕",
    ],
  },
];

const GENERIC = [
  M("restaurant_rounded"),
  "🍴",
  "🍽️",
  "🥘",
  "🍛",
  "🍜",
  "🍲",
  "🥗",
  "🍔",
  "🍕",
  "☕",
  "🍰",
  "🧃",
];

function isIconToken(value: string): boolean {
  return value.startsWith("icon:");
}

const MATERIAL_ICON_NAMES = new Set(
  KEYWORD_OPTIONS.flatMap((e) => e.options)
    .filter(isIconToken)
    .map((v) => v.slice("icon:".length))
    .concat(
      GENERIC.filter(isIconToken).map((v) => v.slice("icon:".length))
    )
);

export function isMaterialIconToken(value: string): boolean {
  return isIconToken(value) && MATERIAL_ICON_NAMES.has(value.slice("icon:".length));
}

/** Ordered, relevant options for a tab name (first item is the default). */
export function getRelevantEmojis(tabName: string): string[] {
  const normalized = tabName.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return [...GENERIC];

  for (const entry of KEYWORD_OPTIONS) {
    if (entry.keywords.some((k) => normalized.includes(k))) {
      return [...entry.options];
    }
  }

  for (const token of normalized.split(" ")) {
    if (token.length < 3) continue;
    for (const entry of KEYWORD_OPTIONS) {
      if (entry.keywords.some((k) => token.includes(k) || k.includes(token))) {
        return [...entry.options];
      }
    }
  }

  return [...GENERIC];
}

/** Default option for a tab name (first relevant). */
export function getDefaultEmoji(tabName: string): string {
  return getRelevantEmojis(tabName)[0];
}

/** Material icon name without prefix, or null when the option is a plain emoji. */
export function materialIconName(option: string): string | null {
  return isIconToken(option) ? option.slice("icon:".length) : null;
}
