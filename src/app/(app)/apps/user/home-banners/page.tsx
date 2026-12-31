"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import HomeTabsManager from "@/components/apps/HomeTabsManager";
import HomeTabConfigPanel from "@/components/apps/HomeTabConfigPanel";
import HomeBannersPreview from "@/components/apps/HomeBannersPreview";
import SearchSuggestionsPanel from "@/components/apps/SearchSuggestionsPanel";
import {
  LiquidProgressButton,
  type LiquidProgressController,
} from "@/components/ui/LiquidProgressButton";
import {
  discardStagedMediaAction,
  getHomeConfigAction,
  saveCarouselSettingsAction,
  saveHomeConfigAction,
  stageHomeMediaUploadAction,
  type HomeConfig,
} from "../home-banner-actions";
import {
  MEDIA_LABELS,
  MIN_BANNER_HEIGHT,
  MIN_BANNER_WIDTH,
  defaultCarouselSettings,
  normalizeHexColor,
  type CarouselSettings,
  type HomeBanner,
  type MediaType,
  type StagedMedia,
} from "@/lib/home-banners-shared";
import { type HomeTabDraft, type HomeTabRow } from "@/lib/home-tabs";
import {
  PREVIEW_GLOBAL_SCOPE,
  type PreviewCarouselMap,
  type PreviewTabStyle,
} from "@/lib/home-preview";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Image as ImageIcon,
  LayoutGrid,
  Save,
  Settings2,
  Smartphone,
  Upload,
  X,
} from "lucide-react";

const DEFAULT_HERO_COLOR = "#FFF8F0";
const DEFAULT_BANNER_COLOR = "#FFF0E6";

/** Draft hero: color or staged/saved media. */
interface DraftHero {
  mediaType: MediaType;
  colorHex: string;
  /** Colour of the header area above the customer app's tabs. */
  tabColor: string;
  /** Colour of the customer app's tab names + icons. */
  tabsTextColor: string;
  /** Colour of the customer app's location icon. */
  locationIconColor: string;
  /** Colour of the customer app's location text. */
  locationTextColor: string;
  /** Colour of the customer app's glass cart/account icons. */
  iconButtonsColor: string;
  mediaUrl: string;
  objectKey: string | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  isStaged: boolean;
}

/** Draft banner: saved row or staged upload, color or media. */
interface DraftBanner {
  localId: string;
  id?: string;
  mediaType: MediaType;
  colorHex: string;
  mediaUrl: string;
  objectKey: string | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  isActive: boolean;
  isStaged: boolean;
}

function heroToDraft(hero: HomeConfig["hero"]): DraftHero {
  return {
    mediaType: hero.mediaType,
    colorHex: hero.colorHex,
    tabColor: hero.tabColor,
    tabsTextColor: hero.tabsTextColor,
    locationIconColor: hero.locationIconColor,
    locationTextColor: hero.locationTextColor,
    iconButtonsColor: hero.iconButtonsColor,
    mediaUrl: hero.mediaUrl,
    objectKey: hero.objectKey,
    fileName: hero.fileName,
    fileSize: hero.fileSize,
    mimeType: hero.mimeType,
    isStaged: false,
  };
}

/** Draft from a saved banner row. */
function bannerToDraft(banner: HomeBanner): DraftBanner {
  return {
    localId: banner.id,
    id: banner.id,
    mediaType: banner.media_type,
    colorHex: banner.color_hex ?? DEFAULT_BANNER_COLOR,
    mediaUrl: banner.image_url,
    objectKey: banner.object_key || null,
    fileName: banner.file_name,
    fileSize: banner.file_size,
    mimeType: banner.mime_type,
    isActive: banner.is_active,
    isStaged: false,
  };
}

function heroSignature(hero: DraftHero): string {
  if (hero.mediaType === "color") {
    return `color:${hero.colorHex}:${hero.tabColor}:${hero.tabsTextColor}:${hero.locationIconColor}:${hero.locationTextColor}:${hero.iconButtonsColor}`;
  }
  return `${hero.mediaType}:${hero.objectKey ?? hero.mediaUrl}:${hero.tabColor}:${hero.tabsTextColor}:${hero.locationIconColor}:${hero.locationTextColor}:${hero.iconButtonsColor}`;
}

function bannerSignature(b: DraftBanner): string {
  if (b.mediaType === "color") return `${b.id ?? b.localId}:color:${b.colorHex}:${b.isActive}`;
  return `${b.id ?? b.objectKey}:${b.mediaType}:${b.isActive}`;
}

function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    let url = "";
    try {
      url = URL.createObjectURL(file);
    } catch {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/** Small inline media preview (images/GIFs auto-animate). */
function MediaPreview({ src, className }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={`${className ?? ""} object-cover`} />;
}

/** Reusable color picker field with an inline HEX input (used for the hero's
 *  text-colour controls). */
function ColorField({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (color: string) => void;
}) {
  const [input, setInput] = useState(value);
  const [err, setErr] = useState<string | null>(null);

  const commit = () => {
    const normalized = normalizeHexColor(input);
    if (!normalized) {
      setErr("Enter a valid HEX color.");
      return;
    }
    setErr(null);
    onChange(normalized);
  };

  return (
    <div className="flex-1 min-w-[220px]">
      <div className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">
        {label}
      </div>
      <div className="flex items-center gap-3">
        <div
          className="relative w-10 h-10 rounded-xl border border-line shrink-0 overflow-hidden"
          style={{ backgroundColor: value || "#FFFFFF" }}
        >
          <input
            type="color"
            value={value || "#FFFFFF"}
            onChange={(e) => {
              const next = e.target.value.toUpperCase();
              setInput(next);
              onChange(next);
            }}
            aria-label={`${label} picker`}
            className="absolute inset-0 w-full h-full cursor-pointer opacity-0"
          />
        </div>
        <div className="flex-1">
          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setErr(null);
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
            }}
            placeholder={placeholder ?? "#FFFFFF (optional)"}
            className={`w-full px-3 py-2 text-sm font-mono border rounded-lg bg-page outline-none transition-colors ${
              err ? "border-red-400 focus:border-red-400" : "border-line focus:border-primary"
            }`}
          />
          {err && <p className="text-xs text-red-500 mt-1">{err}</p>}
        </div>
      </div>
      <p className="text-[11px] text-text-secondary mt-1">
        Leave empty for the default color.
      </p>
    </div>
  );
}

/** Consistent section header used across every card on this page. */
function PanelHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4 text-text-secondary" />
      </div>
      <div>
        <h3 className="text-[15px] font-semibold text-text-primary">{title}</h3>
        <p className="text-sm text-text-secondary mt-1">{description}</p>
      </div>
    </div>
  );
}

function MediaTypeTabs({
  value,
  onChange,
  allowed,
}: {
  value: MediaType;
  onChange: (t: MediaType) => void;
  allowed: MediaType[];
}) {
  return (
    <div className="inline-flex rounded-xl bg-page border border-line p-1 gap-1">
      {allowed.map((type) => (
        <button
          key={type}
          onClick={() => onChange(type)}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
            value === type
              ? "bg-white text-primary shadow-sm"
              : "text-text-secondary hover:text-text-primary"
          }`}
        >
          {MEDIA_LABELS[type]}
        </button>
      ))}
    </div>
  );
}

function HeroEditor({
  hero,
  uploadDisabled,
  onTypeChange,
  onColorChange,
  onTabColorChange,
  onTabsTextColorChange,
  onLocationIconColorChange,
  onLocationTextColorChange,
  onIconButtonsColorChange,
  onUpload,
  onRemoveMedia,
}: {
  hero: DraftHero;
  uploadDisabled: boolean;
  onTypeChange: (t: MediaType) => void;
  onColorChange: (color: string) => void;
  onTabColorChange: (color: string) => void;
  onTabsTextColorChange: (color: string) => void;
  onLocationIconColorChange: (color: string) => void;
  onLocationTextColorChange: (color: string) => void;
  onIconButtonsColorChange: (color: string) => void;
  onUpload: () => void;
  onRemoveMedia: () => void;
}) {
  const [hexInput, setHexInput] = useState(hero.colorHex);
  const [hexError, setHexError] = useState<string | null>(null);

  const applyHex = (raw: string) => {
    const normalized = normalizeHexColor(raw);
    if (!normalized) {
      setHexError("Enter a valid HEX color, e.g. #FFF8F0.");
      return;
    }
    setHexError(null);
    onColorChange(normalized);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div>
          <div className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">Media Type</div>
          <MediaTypeTabs
            value={hero.mediaType}
            onChange={onTypeChange}
            allowed={["color", "image"]}
          />
        </div>

        {hero.mediaType === "color" && (
          <div className="flex-1 min-w-[220px]">
            <div className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">Color</div>
            <div className="flex items-center gap-3">
              <div
                className="relative w-10 h-10 rounded-xl border border-line shrink-0 overflow-hidden"
                style={{ backgroundColor: hero.colorHex }}
              >
                <input
                  type="color"
                  value={hero.colorHex}
                  onChange={(e) => onColorChange(e.target.value.toUpperCase())}
                  aria-label="Hero color picker"
                  className="absolute inset-0 w-full h-full cursor-pointer opacity-0"
                />
              </div>
              <div className="flex-1">
                <input
                  type="text"
                  value={hexInput}
                  onChange={(e) => {
                    setHexInput(e.target.value);
                    setHexError(null);
                  }}
                  onBlur={() => applyHex(hexInput)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applyHex(hexInput);
                  }}
                  placeholder="#FFF8F0"
                  className={`w-full px-3 py-2 text-sm font-mono border rounded-lg bg-page outline-none transition-colors ${
                    hexError
                      ? "border-red-400 focus:border-red-400"
                      : "border-line focus:border-primary"
                  }`}
                />
                {hexError && <p className="text-xs text-red-500 mt-1">{hexError}</p>}
              </div>
            </div>
          </div>
        )}
      </div>

      <div>
        <div className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-3">
          Colour settings
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ColorField
            label="Tab strip colour"
            value={hero.tabColor}
            placeholder="#2E0012 (optional)"
            onChange={onTabColorChange}
          />
          <ColorField
            label="Tabs text & icon colour"
            value={hero.tabsTextColor}
            onChange={onTabsTextColorChange}
          />
          <ColorField
            label="Location icon colour"
            value={hero.locationIconColor}
            onChange={onLocationIconColorChange}
          />
          <ColorField
            label="Location text colour"
            value={hero.locationTextColor}
            onChange={onLocationTextColorChange}
          />
          <ColorField
            label="Cart & account icon colour"
            value={hero.iconButtonsColor}
            onChange={onIconButtonsColorChange}
          />
        </div>
      </div>

      {hero.mediaType !== "color" && (
        <div>
          {hero.mediaUrl ? (
            <div className="relative rounded-xl overflow-hidden border border-line">
              <MediaPreview src={hero.mediaUrl} className="w-full h-32 object-cover" />
              <button
                onClick={onRemoveMedia}
                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                title="Remove media"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={onUpload}
              disabled={uploadDisabled}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold border-2 border-dashed border-line2 rounded-xl text-text-secondary hover:border-primary/50 hover:text-primary transition-colors disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              {uploadDisabled ? "Optimizing..." : `Upload ${MEDIA_LABELS[hero.mediaType]}`}
            </button>
          )}
          <p className="text-xs text-text-secondary mt-2">
            Media fills the hero edge-to-edge.
          </p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Banner carousel settings                                                   */
/* -------------------------------------------------------------------------- */

const CAROUSEL_INTERVAL_OPTIONS = [3, 5, 7, 10, 15] as const;

function CarouselSettingsPanel({
  tabs,
  entries,
  onSaved,
  onMessage,
  onChange,
}: {
  tabs: HomeTabRow[];
  entries: Array<{ tabId: string | null; settings: CarouselSettings }>;
  onSaved: (entry: { tabId: string | null; settings: CarouselSettings }) => void;
  onMessage: (msg: string, isError: boolean) => void;
  /** Reports the effective settings (saved + unsaved) to the Live Preview. */
  onChange?: (map: PreviewCarouselMap) => void;
}) {
  const [scope, setScope] = useState<string>("__global__");
  const tabId = scope === "__global__" ? null : scope;
  const scopeKey = tabId ?? "__global__";
  const [fallbackSettings] = useState(defaultCarouselSettings);
  const globalSettings =
    entries.find((e) => e.tabId === null)?.settings ?? fallbackSettings;
  const stored = entries.find((e) => e.tabId === tabId)?.settings;

  // Per-scope working drafts. Keying them by scope means switching the
  // "Configure" dropdown can never carry one tab's values onto another tab.
  const [drafts, setDrafts] = useState<Record<string, CarouselSettings>>({});
  const settings = drafts[scopeKey] ?? stored ?? globalSettings;
  const setSettings = useCallback(
    (updater: CarouselSettings | ((prev: CarouselSettings) => CarouselSettings)) => {
      setDrafts((prev) => {
        const current = prev[scopeKey] ?? stored ?? globalSettings;
        const next = typeof updater === "function" ? updater(current) : updater;
        return { ...prev, [scopeKey]: next };
      });
    },
    [scopeKey, stored, globalSettings]
  );

  // Report the effective settings per scope so the Live Preview slides exactly
  // like the customer app will once these are saved.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    const effectiveGlobal =
      drafts[PREVIEW_GLOBAL_SCOPE] ??
      entries.find((e) => e.tabId === null)?.settings ??
      defaultCarouselSettings;
    const map: PreviewCarouselMap = { [PREVIEW_GLOBAL_SCOPE]: effectiveGlobal };
    for (const tab of tabs) {
      map[tab.id] =
        drafts[tab.id] ??
        entries.find((e) => e.tabId === tab.id)?.settings ??
        effectiveGlobal;
    }
    onChangeRef.current?.(map);
  }, [drafts, entries, tabs]);

  const save = async (ctrl: LiquidProgressController) => {
    try {
      const result = await saveCarouselSettingsAction(tabId, settings);
      if (result.ok && result.settings) {
        ctrl.complete();
        onSaved({ tabId, settings: result.settings });
        // The saved row is the source of truth again — drop the working draft.
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[scopeKey];
          return next;
        });
        onMessage(
          tabId ? "Carousel settings saved for this tab." : "Global carousel settings saved.",
          false
        );
      } else {
        ctrl.fail();
        onMessage(result.error || "Could not save the carousel settings.", true);
      }
    } catch (e) {
      ctrl.fail();
      onMessage(e instanceof Error ? e.message : "Could not save the carousel settings.", true);
    }
  };

  const usesInherited = tabId !== null && !stored;

  return (
    <div className="bg-white rounded-2xl border border-line p-6">
      <div className="mb-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center shrink-0">
          <Settings2 className="w-4 h-4 text-text-secondary" />
        </div>
        <div>
          <h3 className="text-[15px] font-semibold text-text-primary">Banner Carousel Settings</h3>
          <p className="text-sm text-text-secondary mt-1">
            Auto-slide timing per tab. A tab&apos;s own settings override the global default.
          </p>
        </div>
      </div>

      <label className="block text-xs font-bold uppercase tracking-wide text-text-secondary mb-1.5">
        Configure
      </label>
      <select
        value={scope}
        onChange={(e) => setScope(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-line rounded-lg bg-page outline-none focus:border-primary transition-colors"
      >
        <option value="__global__">Global Default (fallback for every tab)</option>
        {tabs.map((tab) => (
          <option key={tab.id} value={tab.id}>
            {tab.name}
            {entries.some((e) => e.tabId === tab.id) ? "" : " — uses global"}
          </option>
        ))}
      </select>
      {usesInherited && (
        <p className="text-[11px] text-amber-600 mt-1.5">
          This tab currently inherits the global default. Saving creates its own override.
        </p>
      )}

      <div className="mt-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-text-primary">Auto Slide</p>
            <p className="text-xs text-text-secondary">Advance banners automatically.</p>
          </div>
          <button
            onClick={() => setSettings((s) => ({ ...s, autoSlideEnabled: !s.autoSlideEnabled }))}
            role="switch"
            aria-checked={settings.autoSlideEnabled}
            className={`relative w-11 h-6 rounded-full transition-colors ${
              settings.autoSlideEnabled ? "bg-brand" : "bg-line"
            }`}
          >
            <span
              className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                settings.autoSlideEnabled ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        <div>
          <p className="text-sm font-semibold text-text-primary mb-2">Slide Interval</p>
          <div className="flex flex-wrap gap-2">
            {CAROUSEL_INTERVAL_OPTIONS.map((value) => (
              <button
                key={value}
                onClick={() =>
                  setSettings((s) => ({ ...s, slideIntervalSeconds: value }))
                }
                disabled={!settings.autoSlideEnabled}
                className={`px-3 py-1.5 text-xs font-bold rounded-full border transition-colors disabled:opacity-40 ${
                  settings.slideIntervalSeconds === value
                    ? "border-primary bg-primary text-white"
                    : "border-line text-text-secondary hover:bg-surface"
                }`}
              >
                {value} sec
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-text-primary">Infinite Loop</p>
            <p className="text-xs text-text-secondary">Wrap back to the first banner.</p>
          </div>
          <button
            onClick={() => setSettings((s) => ({ ...s, infiniteLoop: !s.infiniteLoop }))}
            role="switch"
            aria-checked={settings.infiniteLoop}
            className={`relative w-11 h-6 rounded-full transition-colors ${
              settings.infiniteLoop ? "bg-brand" : "bg-line"
            }`}
          >
            <span
              className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                settings.infiniteLoop ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-text-primary">Show Indicators</p>
            <p className="text-xs text-text-secondary">Dots below the carousel.</p>
          </div>
          <button
            onClick={() => setSettings((s) => ({ ...s, showIndicators: !s.showIndicators }))}
            role="switch"
            aria-checked={settings.showIndicators}
            className={`relative w-11 h-6 rounded-full transition-colors ${
              settings.showIndicators ? "bg-brand" : "bg-line"
            }`}
          >
            <span
              className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                settings.showIndicators ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>
      </div>

      <LiquidProgressButton
        variant="ink"
        icon={Save}
        size="sm"
        successLabel="Saved"
        errorLabel="Try again"
        onPress={save}
        className="mt-5"
      >
        Save Carousel Settings
      </LiquidProgressButton>
    </div>
  );
}

export default function HomeBannersPage() {
  const [saved, setSaved] = useState<HomeConfig | null>(null);
  const [draft, setDraft] = useState<{
    hero: DraftHero;
    banners: DraftBanner[];
  }>({
    hero: {
      mediaType: "color",
      colorHex: DEFAULT_HERO_COLOR,
      tabColor: "",
      tabsTextColor: "",
      locationIconColor: "",
      locationTextColor: "",
      iconButtonsColor: "",
      mediaUrl: "",
      objectKey: null,
      fileName: "",
      fileSize: 0,
      mimeType: "",
      isStaged: false,
    },
    banners: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<{ kind: "hero" } | null>(null);

  const [tabs, setTabs] = useState<HomeTabRow[]>([]);
  const [carouselEntries, setCarouselEntries] = useState<Array<{ tabId: string | null; settings: CarouselSettings }>>([]);

  // Live Preview state, reported by the panels on this page (unsaved drafts
  // included) so the phone shows the exact home screen being edited.
  const [previewTabs, setPreviewTabs] = useState<HomeTabDraft[]>([]);
  const [previewTabsEnabled, setPreviewTabsEnabled] = useState(true);
  const [previewSuggestions, setPreviewSuggestions] = useState<string[]>([]);
  const [previewTabStyles, setPreviewTabStyles] = useState<
    Record<string, PreviewTabStyle>
  >({});
  const [previewCarousel, setPreviewCarousel] = useState<PreviewCarouselMap>({});

  const handleTabsPreviewChange = useCallback(
    (state: { tabs: HomeTabDraft[]; enabled: boolean }) => {
      setPreviewTabs(state.tabs);
      setPreviewTabsEnabled(state.enabled);
    },
    []
  );

  const hasChanges = Boolean(
    saved &&
      (heroSignature(draft.hero) !== heroSignature(heroToDraft(saved.hero)) ||
        draft.banners.map(bannerSignature).join("|") !==
          saved.banners.map(bannerToDraft).map(bannerSignature).join("|"))
  );

  const applyConfig = useCallback((config: HomeConfig) => {
    setSaved(config);
    setTabs(config.tabs ?? []);
    setCarouselEntries(config.carouselSettings ?? []);
    setDraft({
      hero: heroToDraft(config.hero),
      banners: config.banners.map(bannerToDraft),
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getHomeConfigAction();
      if (cancelled) return;
      if (result.ok && result.config) {
        applyConfig(result.config);
      } else {
        setLoadError(result.error || "Failed to load home configuration.");
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyConfig]);

  const handleRetry = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const result = await getHomeConfigAction();
    if (result.ok && result.config) {
      applyConfig(result.config);
    } else {
      setLoadError(result.error || "Failed to load home configuration.");
    }
    setLoading(false);
  }, [applyConfig]);

  // Warn before closing/leaving with unsaved changes.
  useEffect(() => {
    if (!hasChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasChanges]);

  // Also intercept internal (client-side) navigation links while dirty.
  useEffect(() => {
    if (!hasChanges) return;
    const onClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.("a");
      if (!target) return;
      const href = target.getAttribute("href") ?? "";
      if (href.startsWith("javascript:") || href.startsWith("#")) return;
      if (!window.confirm("You have unsaved changes. Leave without saving?")) {
        e.preventDefault();
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [hasChanges]);

  const showMessage = (msg: string, isError: boolean) => {
    if (isError) setError(msg);
    else setSuccess(msg);
    setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 4000);
  };

  const openFilePicker = () => {
    setUploadTarget({ kind: "hero" });
    fileInputRef.current?.click();
  };

  /** Returns a newly staged DraftMedia or null on failure. */
  const stageFromFile = useCallback(async (file: File): Promise<StagedMedia | null> => {
    const dims =
      file.type.startsWith("image/") && file.type !== "image/gif"
        ? await readImageDimensions(file)
        : null;
    if (file.type.startsWith("image/") && file.type !== "image/gif" && !dims) {
      showMessage("Could not read the image. Try a JPG, PNG or WebP file.", true);
      return null;
    }
    if (
      dims &&
      (dims.width < MIN_BANNER_WIDTH || dims.height < MIN_BANNER_HEIGHT)
    ) {
      showMessage(
        `Image must be at least ${MIN_BANNER_WIDTH}Ã—${MIN_BANNER_HEIGHT}px. It is ${dims.width}Ã—${dims.height}px.`,
        true
      );
      return null;
    }

    setUploading(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    if (dims) {
      formData.append("width", String(dims.width));
      formData.append("height", String(dims.height));
    }
    const result = await stageHomeMediaUploadAction(formData);
    setUploading(false);
    if (!result.ok || !result.staged) {
      showMessage(result.error || "Upload failed", true);
      return null;
    }
    return result.staged;
  }, []);

  const handleUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = "";

      const target = uploadTarget;
      setUploadTarget(null);
      if (!target || target.kind !== "hero") return;

      const staged = await stageFromFile(file);
      if (!staged) return;

      setDraft((prev) => {
        const oldStaged = prev.hero.isStaged ? prev.hero.objectKey : null;
        if (oldStaged) void discardStagedMediaAction(oldStaged);
        return {
          ...prev,
          hero: {
            mediaType: staged.mediaType,
            colorHex: prev.hero.colorHex,
            tabColor: prev.hero.tabColor,
            tabsTextColor: prev.hero.tabsTextColor,
            locationIconColor: prev.hero.locationIconColor,
            locationTextColor: prev.hero.locationTextColor,
            iconButtonsColor: prev.hero.iconButtonsColor,
            mediaUrl: staged.mediaUrl,
            objectKey: staged.objectKey,
            fileName: staged.fileName,
            fileSize: staged.fileSize,
            mimeType: staged.mimeType,
            isStaged: true,
          },
        };
      });
      showMessage("Hero media staged â€” press Save Changes to publish.", false);
    },
    [uploadTarget, stageFromFile]
  );

  const handleSave = useCallback(async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    const payloadBanners = draft.banners.map((b) => ({
      id: b.id,
      mediaType: b.mediaType,
      colorHex: b.colorHex,
      objectKey: b.objectKey ?? undefined,
      mediaUrl: b.mediaUrl || undefined,
      fileName: b.fileName || undefined,
      fileSize: b.fileSize || undefined,
      mimeType: b.mimeType || undefined,
      isActive: b.isActive,
    }));
    const result = await saveHomeConfigAction({
      hero: {
        mediaType: draft.hero.mediaType,
        colorHex: draft.hero.colorHex,
        tabColor: draft.hero.tabColor || undefined,
        tabsTextColor: draft.hero.tabsTextColor || undefined,
        locationIconColor: draft.hero.locationIconColor || undefined,
        locationTextColor: draft.hero.locationTextColor || undefined,
        iconButtonsColor: draft.hero.iconButtonsColor || undefined,
        objectKey: draft.hero.objectKey ?? undefined,
        mediaUrl: draft.hero.mediaUrl || undefined,
        fileName: draft.hero.fileName || undefined,
        fileSize: draft.hero.fileSize || undefined,
        mimeType: draft.hero.mimeType || undefined,
      },
      banners: payloadBanners,
    });
    setSaving(false);

    if (result.ok && result.config) {
      applyConfig({
        ...result.config,
        tabs: result.config.tabs ?? tabs,
        carouselSettings: result.config.carouselSettings ?? carouselEntries,
      });
      showMessage("Changes saved and published to the customer app.", false);
    } else {
      showMessage(result.error || "Save failed. Your changes are kept â€” please retry.", true);
    }
  }, [draft, tabs, carouselEntries, applyConfig]);

  return (
    <DashboardLayout fullWidth>
      <div className="sticky top-0 z-30 py-2 bg-page/90 backdrop-blur-md flex flex-col gap-4 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div>
            <Link
              href="/apps/user"
              className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to User App
            </Link>
            <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
              Hero Section
            </h1>
            <p className="text-sm text-text-secondary mt-1.5">
              Design the customer home screen — hero, tabs, banners and search suggestions.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {hasChanges && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                Unsaved changes
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={!hasChanges || saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-ink rounded-full hover:shadow-lg hover:shadow-black/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? (
                <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>

        {error && (
          <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
        {success && (
          <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-green-50 text-green-600 text-sm">
            <Check className="w-4 h-4 shrink-0" />
            {success}
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-line p-6 animate-pulse">
          <div className="h-4 w-40 bg-surface rounded mb-2" />
          <div className="h-3 w-64 bg-surface rounded" />
          <div className="mt-4 h-40 bg-surface rounded-xl" />
        </div>
      ) : loadError ? (
        <div className="bg-white rounded-2xl border border-line p-10 text-center">
          <div className="w-12 h-12 mx-auto mb-4 bg-red-50 rounded-full flex items-center justify-center">
            <AlertCircle className="w-6 h-6 text-red-500" />
          </div>
          <p className="text-sm text-text-secondary mb-4">{loadError}</p>
          <button
            onClick={handleRetry}
            className="px-4 py-2 text-sm font-semibold text-white bg-brand rounded-lg hover:opacity-90"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Left column: every editor. This is the only part that scrolls —
              the preview on the right stays put. */}
          <div className="flex min-w-0 flex-col gap-6">
            <div className="bg-white rounded-2xl border border-line p-6">
              <PanelHeader
                icon={ImageIcon}
                title="Hero Background"
                description="One seamless hero: a solid color or media filling the whole section edge-to-edge."
              />
              <HeroEditor
                hero={draft.hero}
                uploadDisabled={uploading}
                onTypeChange={(t) =>
                  setDraft((prev) => ({ ...prev, hero: { ...prev.hero, mediaType: t } }))
                }
                onColorChange={(color) =>
                  setDraft((prev) => ({ ...prev, hero: { ...prev.hero, colorHex: color, mediaType: "color" } }))
                }
                onTabColorChange={(color) =>
                  setDraft((prev) => ({ ...prev, hero: { ...prev.hero, tabColor: color } }))
                }
                onTabsTextColorChange={(color) =>
                  setDraft((prev) => ({ ...prev, hero: { ...prev.hero, tabsTextColor: color } }))
                }
                onLocationIconColorChange={(color) =>
                  setDraft((prev) => ({ ...prev, hero: { ...prev.hero, locationIconColor: color } }))
                }
                onLocationTextColorChange={(color) =>
                  setDraft((prev) => ({ ...prev, hero: { ...prev.hero, locationTextColor: color } }))
                }
                onIconButtonsColorChange={(color) =>
                  setDraft((prev) => ({ ...prev, hero: { ...prev.hero, iconButtonsColor: color } }))
                }
                onUpload={openFilePicker}
                onRemoveMedia={() =>
                  setDraft((prev) => {
                    const oldStaged = prev.hero.isStaged ? prev.hero.objectKey : null;
                    if (oldStaged) void discardStagedMediaAction(oldStaged);
                    return {
                      ...prev,
                      hero: {
                        mediaType: "color",
                        colorHex: prev.hero.colorHex || DEFAULT_HERO_COLOR,
                        tabColor: prev.hero.tabColor,
                        tabsTextColor: prev.hero.tabsTextColor,
                        locationIconColor: prev.hero.locationIconColor,
                        locationTextColor: prev.hero.locationTextColor,
                        iconButtonsColor: prev.hero.iconButtonsColor,
                        mediaUrl: "",
                        objectKey: null,
                        fileName: "",
                        fileSize: 0,
                        mimeType: "",
                        isStaged: false,
                      },
                    };
                  })
                }
              />
            </div>

            <CarouselSettingsPanel
              tabs={tabs}
              entries={carouselEntries}
              onMessage={showMessage}
              onChange={setPreviewCarousel}
              onSaved={(entry) =>
                setCarouselEntries((prev) => [
                  ...prev.filter((e) => e.tabId !== entry.tabId),
                  entry,
                ])
              }
            />

            <div className="bg-white rounded-2xl border border-line p-6">
              <PanelHeader
                icon={LayoutGrid}
                title="Home Screen Tabs"
                description="Manage tabs displayed on the customer home screen."
              />
              <HomeTabsManager onChange={handleTabsPreviewChange} />
            </div>

            <HomeTabConfigPanel onChange={setPreviewTabStyles} />

            <SearchSuggestionsPanel onDraftChange={setPreviewSuggestions} />
          </div>

          {/* Right column: the live preview, pinned while the editors scroll. */}
          <div className="flex flex-col gap-6 lg:sticky lg:top-[7rem] lg:self-start">
            <div className="bg-white rounded-2xl border border-line p-6">
              <PanelHeader
                icon={Smartphone}
                title="Live Preview"
                description="Previews your draft. Nothing is published until you press Save Changes."
              />
              <HomeBannersPreview
                hero={draft.hero}
                banners={draft.banners
                  .filter((banner) => banner.isActive)
                  .map((banner) => ({
                    id: banner.id ?? banner.localId,
                    mediaType: banner.mediaType,
                    colorHex: banner.colorHex,
                    mediaUrl: banner.mediaUrl,
                  }))}
                tabs={previewTabs
                  .filter((tab) => tab.visible)
                  .map((tab) => ({
                    id: tab.clientId,
                    name: tab.name,
                    icon: tab.emoji,
                    color: tab.color,
                  }))}
                tabsEnabled={previewTabsEnabled}
                suggestions={previewSuggestions}
                tabStyles={previewTabStyles}
                carouselByTab={previewCarousel}
              />
              <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
                Click a tab to preview its own hero and banner. Slide timing, dots
                and looping follow the carousel settings. The preview never adds to
                a cart.
              </p>
            </div>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={handleUpload}
        className="hidden"
      />
    </DashboardLayout>
  );
}
