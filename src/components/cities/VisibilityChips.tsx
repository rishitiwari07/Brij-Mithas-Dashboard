"use client";

import { useEffect, useState } from "react";
import {
  getHomeTabsAction,
  type HomeTab,
} from "@/app/(app)/apps/user/tabs-actions";
import {
  getCitiesAction,
  type City,
} from "@/app/(app)/apps/user/cities-actions";

type Options = { tabs: HomeTab[]; cities: City[] };
let optionsCache: Promise<Options> | null = null;

function loadOptions(): Promise<Options> {
  if (!optionsCache) {
    optionsCache = Promise.all([getHomeTabsAction(), getCitiesAction()])
      .then(([t, c]) => ({ tabs: t.tabs ?? [], cities: c.cities ?? [] }))
      .catch((err) => {
        optionsCache = null;
        throw err;
      });
  }
  return optionsCache;
}

function Chip({
  label,
  on,
  disabled,
  onClick,
  title,
}: {
  label: string;
  on: boolean;
  disabled?: boolean;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`px-2.5 h-7 rounded-full text-[12px] font-semibold border transition-colors ${
        on
          ? "bg-primary text-white border-primary"
          : "bg-white text-text-secondary border-line hover:border-primary/40 hover:text-text-primary"
      } disabled:opacity-50`}
    >
      {label}
    </button>
  );
}

/**
 * Tab + city assignment chips for category/product visibility.
 *
 * Semantics (matches the DB): `null` tab_ids on a category = hidden from all
 * tabs, on a product = inherit the category's tabs; `null` city_ids = every
 * city. `tabDefault="all"` pre-selects every tab (create flows, bulk assign).
 */
export default function VisibilityChips({
  tabIds,
  cityIds,
  onTabIdsChange,
  onCityIdsChange,
  tabDefault = "current",
  tabsHint,
  tabsHidden = false,
  className = "",
}: {
  tabIds: string[] | null;
  cityIds: string[] | null;
  onTabIdsChange: (next: string[] | null) => void;
  onCityIdsChange: (next: string[] | null) => void;
  /** "all" pre-selects every tab once tabs load; "current"/"inherit" keep the value. */
  tabDefault?: "all" | "current" | "inherit";
  tabsHint?: string;
  /**
   * When true, the "Show in tabs" section (All / None + tab chips) is not
   * rendered. The underlying tab value is still kept/initialized as usual, so
   * hiding the UI never changes what gets saved.
   */
  tabsHidden?: boolean;
  className?: string;
}) {
  const [options, setOptions] = useState<Options | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadOptions()
      .then((o) => {
        if (!cancelled) setOptions(o);
      })
      .catch(() => {
        if (!cancelled) setOptions({ tabs: [], cities: [] });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!options || tabDefault !== "all" || tabIds !== null) return;
    if (options.tabs.length > 0) onTabIdsChange(options.tabs.map((t) => t.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, tabDefault]);

  const tabs = options?.tabs ?? [];
  const cities = options?.cities ?? [];
  const selectedTabs = tabIds ?? [];
  const selectedCities = cityIds ?? [];

  const toggleTab = (id: string) => {
    const next = selectedTabs.includes(id)
      ? selectedTabs.filter((t) => t !== id)
      : [...selectedTabs, id];
    onTabIdsChange(next.length === 0 ? null : next);
  };

  const toggleCity = (id: string) => {
    const next = selectedCities.includes(id)
      ? selectedCities.filter((c) => c !== id)
      : [...selectedCities, id];
    onCityIdsChange(next.length === 0 ? null : next);
  };

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {!tabsHidden && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-text-secondary">
              Show in tabs{" "}
              <span className="font-normal text-text-secondary/70">
                — {tabsHint ?? "none selected = no tabs"}
              </span>
            </span>
            {tabs.length > 0 && (
              <span className="flex gap-2 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => onTabIdsChange(tabs.map((t) => t.id))}
                  className="text-primary hover:underline"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => onTabIdsChange(null)}
                  className="text-text-secondary hover:underline"
                >
                  None
                </button>
              </span>
            )}
          </div>
          {!options ? (
            <div className="h-7 w-40 bg-surface rounded-full animate-pulse" />
          ) : tabs.length === 0 ? (
            <p className="text-xs text-text-secondary">
              No tabs defined yet — add tabs under User App → Home Screen Tabs.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {tabs.map((tab) => (
                <Chip
                  key={tab.id}
                  label={tab.name}
                  on={selectedTabs.includes(tab.id)}
                  onClick={() => toggleTab(tab.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div>
        <span className="block text-xs font-semibold text-text-secondary mb-1.5">
          Show in cities{" "}
          <span className="font-normal text-text-secondary/70">
            — none selected = all cities
          </span>
        </span>
        {!options ? (
          <div className="h-7 w-40 bg-surface rounded-full animate-pulse" />
        ) : cities.length === 0 ? (
          <p className="text-xs text-text-secondary">
            No cities defined yet — everything shows everywhere. Add cities
            under User App → Cities.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {cities.map((city) => (
              <Chip
                key={city.id}
                label={city.is_active ? city.name : `${city.name} (off)`}
                on={selectedCities.includes(city.id)}
                onClick={() => toggleCity(city.id)}
                title={
                  city.is_active
                    ? undefined
                    : "Inactive — customers never match this city"
                }
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
