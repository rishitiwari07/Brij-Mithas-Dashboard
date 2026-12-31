"use client";

import type { City } from "@/app/(app)/apps/user/cities-actions";

/**
 * City restriction chips. `value = null` means unrestricted (shown in every
 * city); a non-empty array is an allow-list. Deselecting every chip returns to
 * null.
 */
export default function CityChips({
  value,
  onChange,
  cities,
  loading = false,
}: {
  value: string[] | null;
  onChange: (next: string[] | null) => void;
  cities: City[];
  loading?: boolean;
}) {
  const selected = value ?? [];

  const toggle = (id: string) => {
    const has = selected.includes(id);
    const next = has
      ? selected.filter((c) => c !== id)
      : [...selected, id];
    onChange(next.length === 0 ? null : next);
  };

  return (
    <div>
      <span className="block text-xs font-semibold text-text-secondary mb-1.5">
        Show in cities{" "}
        <span className="font-normal text-text-secondary/70">
          — none selected = all cities
        </span>
      </span>
      {loading ? (
        <div className="h-8 w-40 bg-surface rounded-lg animate-pulse" />
      ) : cities.length === 0 ? (
        <p className="text-xs text-text-secondary">
          No cities defined yet — everything shows everywhere. Add cities under
          User App → Cities.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {cities.map((city) => {
            const on = selected.includes(city.id);
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => toggle(city.id)}
                className={`px-2.5 h-7 rounded-full text-[12px] font-semibold border transition-colors ${
                  on
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-text-secondary border-line hover:border-primary/40 hover:text-text-primary"
                }`}
                title={
                  city.is_active
                    ? undefined
                    : `${city.name} is inactive — customers never match it`
                }
              >
                {city.name}
                {!city.is_active && " (off)"}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
