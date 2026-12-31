"use client";

import type { CategoryOption } from "@/types/items";

export default function CategoryFilters({
  categories,
  active,
  onChange,
}: {
  categories: CategoryOption[];
  active: string;
  onChange: (id: string | null) => void;
}) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-2 scrollbar-none">
      <button
        onClick={() => onChange(null)}
        className={`shrink-0 px-4 py-2 text-[12px] font-semibold rounded-full border transition-all duration-200 whitespace-nowrap active:scale-[0.98] ${
          active === ""
            ? "bg-brand text-white border-transparent shadow-md shadow-primary/20"
            : "bg-white text-text-secondary border-line hover:border-line2 hover:text-text-primary hover:shadow-sm"
        }`}
      >
        All
      </button>
      {categories.map((cat) => (
        <button
          key={cat.id}
          onClick={() => onChange(cat.id)}
          className={`shrink-0 px-4 py-2 text-[12px] font-semibold rounded-full border transition-all duration-200 whitespace-nowrap active:scale-[0.98] ${
            active === cat.id
              ? "bg-brand text-white border-transparent shadow-md shadow-primary/20"
              : "bg-white text-text-secondary border-line hover:border-line2 hover:text-text-primary hover:shadow-sm"
          }`}
        >
          {cat.name_hi || cat.name}
        </button>
      ))}
    </div>
  );
}
