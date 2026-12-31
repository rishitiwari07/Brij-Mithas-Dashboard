"use client";

import { useEffect, useState } from "react";
import {
  BatteryFull,
  ChevronDown,
  ImageOff,
  MapPin,
  Search,
  ShoppingBag,
  Signal,
  User,
  Wifi,
} from "lucide-react";
import { TabIcon } from "@/components/apps/TabIcon";
import {
  defaultCarouselSettings,
  normalizeHexColor,
  type CarouselSettings,
} from "@/lib/home-banners-shared";
import {
  PREVIEW_GLOBAL_SCOPE,
  type PreviewBanner,
  type PreviewCarouselMap,
  type PreviewHero,
  type PreviewTab,
  type PreviewTabStyle,
} from "@/lib/home-preview";

/**
 * Customer-app home screen preview (Hero Section page).
 *
 * Mirrors what the Flutter customer app paints, at phone scale: the tab strip on
 * the dashboard's tab-strip colour, the hero background (colour or media) behind
 * the location row and search bar, and the promotional banner carousel below
 * with its auto-slide settings and dots.
 *
 * Everything is live against the page's drafts: clicking a tab shows that tab's
 * own hero/banner when it has one, the banner advances with the configured
 * interval, and the search bar rotates the search suggestions. Purely
 * presentational — nothing here can publish a change or add to a cart.
 */

const FALLBACK_TAB_TOP = "#2E0012";
const FALLBACK_TAB_BOTTOM = "#6E0B36";
const FALLBACK_ACTIVE_PILL = "#25C866";
const FALLBACK_HERO_COLOR = "#FFF8F0";
const FALLBACK_SEARCH_TEXT = "biryani near me";
const SUGGESTION_ROTATE_MS = 2600;

/** Dark or light ink, whichever stays legible on a hex background. */
function readableOn(hex: string): string {
  const value = normalizeHexColor(hex) ?? "#FFFFFF";
  const r = parseInt(value.slice(1, 3), 16);
  const g = parseInt(value.slice(3, 5), 16);
  const b = parseInt(value.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#1B1B1F" : "#FFFFFF";
}

/** Search bar text, rotating through the restaurant's suggestions. */
function SearchHint({ suggestions }: { suggestions: string[] }) {
  const list = suggestions.length > 0 ? suggestions : [FALLBACK_SEARCH_TEXT];
  const count = list.length;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (count < 2) return;
    const timer = setInterval(() => {
      setIndex((prev) => prev + 1);
    }, SUGGESTION_ROTATE_MS);
    return () => clearInterval(timer);
  }, [count]);

  return (
    <span className="truncate">Search “{list[index % count] ?? list[0]}”</span>
  );
}

/** One banner surface: photo/GIF when it has media, flat colour otherwise. */
function BannerFace({
  banner,
  heroColor,
  className,
}: {
  banner: PreviewBanner;
  heroColor: string;
  className?: string;
}) {
  const hasMedia = banner.mediaType !== "color" && Boolean(banner.mediaUrl);
  const color = normalizeHexColor(banner.colorHex ?? "") ?? "#FFF0E6";

  if (!hasMedia) {
    return <div className={className} style={{ backgroundColor: color }} />;
  }

  return (
    <div className={className} style={{ backgroundColor: heroColor }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={banner.mediaUrl}
        alt=""
        className="h-full w-full object-cover"
        draggable={false}
      />
    </div>
  );
}

/** Banner strip: auto-slide, infinite loop and dots, per the carousel settings. */
function BannerCarousel({
  banners,
  heroColor,
  settings,
}: {
  banners: PreviewBanner[];
  heroColor: string;
  settings: CarouselSettings;
}) {
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, Math.max(banners.length - 1, 0));

  useEffect(() => {
    if (!settings.autoSlideEnabled || banners.length < 2) return;
    const intervalMs = Math.max(1, settings.slideIntervalSeconds) * 1000;
    const timer = setInterval(() => {
      setIndex((prev) => {
        const next = prev + 1;
        if (next < banners.length) return next;
        return settings.infiniteLoop ? 0 : prev;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [
    settings.autoSlideEnabled,
    settings.slideIntervalSeconds,
    settings.infiniteLoop,
    banners.length,
  ]);

  if (banners.length === 0) {
    return (
      <div className="flex h-[100px] flex-col items-center justify-center gap-1 border-b border-dashed border-line2 text-muted">
        <ImageOff size={12} />
        <span className="text-[7px]">No active banner</span>
      </div>
    );
  }

  return (
    <div>
      <div className="relative h-[100px] w-full overflow-hidden">
        {banners.map((banner, i) => (
          <BannerFace
            key={banner.id || `banner-${i}`}
            banner={banner}
            heroColor={heroColor}
            className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${
              i === safeIndex ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
        {/* Soft top fade so the strip blends into the hero colour above. */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-8"
          style={{
            background: `linear-gradient(to bottom, ${heroColor}, transparent)`,
          }}
        />
      </div>

      {settings.showIndicators && banners.length > 1 && (
        <div className="flex items-center justify-center gap-1 py-1.5">
          {banners.map((banner, i) => (
            <button
              key={banner.id || `dot-${i}`}
              type="button"
              aria-label={`Show banner ${i + 1}`}
              onClick={() => setIndex(i)}
              className={`h-[3px] rounded-full transition-all ${
                i === safeIndex ? "w-4 bg-ink/70" : "w-1.5 bg-ink/25"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function HomeBannersPreview({
  hero,
  banners,
  tabs,
  tabsEnabled,
  suggestions,
  tabStyles,
  carouselByTab,
}: {
  hero: PreviewHero;
  banners: PreviewBanner[];
  /** Visible tabs only, in the dashboard's saved/edited order. */
  tabs: PreviewTab[];
  tabsEnabled: boolean;
  suggestions: string[];
  tabStyles: Record<string, PreviewTabStyle>;
  carouselByTab: PreviewCarouselMap;
}) {
  const [selectedTabId, setSelectedTabId] = useState<string | null>(null);

  // A removed tab can never leave the preview on a stale selection: the
  // selected tab is derived, falling back to the first tab in the bar.
  const activeTab =
    tabs.find((tab) => tab.id === selectedTabId) ?? tabs[0] ?? null;
  const activeTabId = activeTab?.id ?? null;
  const tabStyle = activeTab ? tabStyles[activeTab.id] : undefined;

  // The selected tab's own hero media wins; its colours still come from the
  // global hero (the per-tab editor only stores a background).
  const activeHero: PreviewHero = tabStyle
    ? {
        ...hero,
        mediaType: tabStyle.hero.mediaType,
        colorHex: tabStyle.hero.colorHex,
        mediaUrl: tabStyle.hero.mediaUrl,
      }
    : hero;

  const activeBanners: PreviewBanner[] = tabStyle?.banner
    ? [tabStyle.banner]
    : banners;

  const carousel: CarouselSettings =
    (activeTab ? carouselByTab[activeTab.id] : undefined) ??
    carouselByTab[PREVIEW_GLOBAL_SCOPE] ??
    defaultCarouselSettings;

  const tabTop = normalizeHexColor(activeHero.tabColor) ?? FALLBACK_TAB_TOP;
  const tabBottom = normalizeHexColor(activeHero.tabColor) ?? FALLBACK_TAB_BOTTOM;
  const tabLabelColor =
    normalizeHexColor(activeHero.tabsTextColor) ?? readableOn(tabTop);
  const statusIconColor = readableOn(tabTop);

  const heroColor =
    normalizeHexColor(activeHero.colorHex) ?? FALLBACK_HERO_COLOR;
  const locationIconColor =
    normalizeHexColor(activeHero.locationIconColor) ?? "#FFFFFF";
  const locationTextColor =
    normalizeHexColor(activeHero.locationTextColor) ?? "#FFFFFF";
  const iconButtonsColor =
    normalizeHexColor(activeHero.iconButtonsColor) ?? "#FFFFFF";
  const heroMediaUrl =
    activeHero.mediaType !== "color" ? activeHero.mediaUrl : "";

  const statusBar = (
    <div
      className="flex items-center justify-between px-4 pb-1 pt-2 text-[7px] font-semibold"
      style={{ color: statusIconColor }}
    >
      <span>9:41</span>
      <span className="flex items-center gap-1">
        <Signal size={6} />
        <Wifi size={6} />
        <BatteryFull size={7} />
      </span>
    </div>
  );

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Same frame geometry as the other dashboard previews (280×620). */}
      <div className="relative h-[620px] w-[280px] rounded-[40px] bg-black p-3 shadow-pop">
        <div className="absolute left-1/2 top-0 z-10 h-6 w-28 -translate-x-1/2 rounded-b-2xl bg-black" />

        <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[32px] bg-white">
          {/* Tab strip — the customer app's band, with one pill per tab. */}
          {tabsEnabled && (
            <div
              className="shrink-0"
              style={{
                background: `linear-gradient(to bottom, ${tabTop}, ${tabBottom})`,
              }}
            >
              {statusBar}
              {tabs.length > 0 && (
                <div
                  className="flex items-center gap-1 overflow-x-auto px-2 pb-1.5 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="tablist"
                  aria-label="Customer app tabs"
                >
                  {tabs.map((tab) => {
                    const active = tab.id === activeTabId;
                    const pill = tab.color ?? FALLBACK_ACTIVE_PILL;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        title={tab.name}
                        onClick={() => setSelectedTabId(tab.id)}
                        className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 transition-all"
                        style={{
                          backgroundColor: active ? pill : "transparent",
                          color: tabLabelColor,
                          opacity: active ? 1 : 0.72,
                        }}
                      >
                        <span className="flex h-2.5 w-2.5 items-center justify-center text-[9px] leading-none">
                          <TabIcon value={tab.icon} className="h-2.5 w-2.5" />
                        </span>
                        <span className="max-w-[64px] truncate text-[7px] font-semibold">
                          {tab.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Hero: the dashboard's exact colour (or media) behind the location
              row and search bar, ending right below the search row. */}
          <div
            className="relative shrink-0"
            style={{ backgroundColor: heroColor }}
          >
            {heroMediaUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={heroMediaUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
                draggable={false}
              />
            ) : null}

            <div className="relative px-2.5 pb-2.5 pt-0.5">
              {!tabsEnabled && statusBar}

              <div className="flex items-center gap-1.5">
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  <MapPin
                    size={8}
                    style={{ color: locationIconColor }}
                    className="shrink-0"
                  />
                  <span
                    className="truncate text-[7.5px] font-semibold"
                    style={{ color: locationTextColor }}
                  >
                    Delivery to · Home
                  </span>
                  <ChevronDown
                    size={7}
                    style={{ color: locationIconColor }}
                    className="shrink-0"
                  />
                </div>
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border backdrop-blur-sm"
                  style={{
                    color: iconButtonsColor,
                    borderColor: `${iconButtonsColor}55`,
                    backgroundColor: `${iconButtonsColor}1F`,
                  }}
                >
                  <ShoppingBag size={8} />
                </span>
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border backdrop-blur-sm"
                  style={{
                    color: iconButtonsColor,
                    borderColor: `${iconButtonsColor}55`,
                    backgroundColor: `${iconButtonsColor}1F`,
                  }}
                >
                  <User size={8} />
                </span>
              </div>

              <div className="mt-1.5 flex items-center gap-1.5">
                <div className="flex h-[22px] flex-[6] min-w-0 items-center gap-1 rounded-md bg-white px-1.5 text-[#6B7280] shadow-sm">
                  <Search size={8} className="shrink-0" />
                  <SearchHint suggestions={suggestions} />
                </div>
                <div className="flex h-[22px] flex-[3] items-center justify-center gap-0.5 rounded-md bg-white/95 text-[#F52F35] shadow-sm">
                  <span className="text-[6px] font-bold tracking-wide">OFFER</span>
                  <span className="text-[5.5px] font-semibold text-[#6B7280]">
                    50% OFF
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Promotional banners: full width, directly below the hero. */}
          <BannerCarousel
            key={`${activeTabId ?? "global"}:${activeBanners
              .map((banner) => banner.id)
              .join(",")}:${activeBanners.length}`}
            banners={activeBanners}
            heroColor={heroColor}
            settings={carousel}
          />

          {/* Rest of the feed, at the app's own rhythm: the category rail and
              the section rows are configured on their own pages, so they stay
              neutral placeholders here. */}
          <div className="min-h-0 flex-1 overflow-hidden px-3 pt-3">
            <div className="flex gap-1.5">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="flex flex-1 flex-col items-center gap-1">
                  <div className="h-7 w-7 rounded-full bg-surface3" />
                  <div className="h-1 w-7 rounded-full bg-surface3" />
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between">
              <div className="h-2 w-24 rounded-full bg-surface3" />
              <div className="h-1.5 w-8 rounded-full bg-surface3" />
            </div>

            {[0, 1, 2].map((row) => (
              <div key={row} className="mt-1.5 flex gap-1.5">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="min-w-0 flex-1">
                    <div className="aspect-[170/118] w-full rounded-lg bg-surface3" />
                    <div className="mt-1 h-1.5 w-full rounded-full bg-surface3" />
                    <div className="mt-1 h-1.5 w-2/3 rounded-full bg-surface3" />
                  </div>
                ))}
              </div>
            ))}

            <div className="mt-3 h-9 w-full rounded-lg bg-surface3" />

            <p className="mt-2 text-center text-[6.5px] leading-relaxed text-muted">
              Categories, sections and offers are configured on their own pages.
            </p>
          </div>
        </div>
      </div>

      <p className="text-[11px] font-medium text-text-secondary">
        {activeTab ? (
          <>
            Viewing tab:{" "}
            <span className="font-semibold text-text-primary">
              {activeTab.name}
            </span>
            {tabStyle ? " · using its own hero/banner" : " · using the global hero"}
          </>
        ) : (
          "No visible tabs — the global hero is shown"
        )}
      </p>
    </div>
  );
}
