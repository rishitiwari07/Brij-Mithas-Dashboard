"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ImageIcon,
  Layers,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  discardStagedMediaAction,
  getHomeTabConfigsAction,
  resetHomeTabConfigAction,
  saveHomeTabConfigAction,
  stageHomeMediaUploadAction,
  type HomeTabConfig,
} from "@/app/(app)/apps/user/home-banner-actions";
import {
  getHomeTabsAction,
  type HomeTab,
} from "@/app/(app)/apps/user/tabs-actions";
import {
  DEFAULT_HERO_COLOR,
  MEDIA_LABELS,
  MEDIA_TYPES,
  MIN_BANNER_HEIGHT,
  MIN_BANNER_WIDTH,
  normalizeHexColor,
  type HeroConfig,
  type HomeBanner,
  type MediaType,
  type StagedMedia,
} from "@/lib/home-banners-shared";
import { type PreviewTabStyle } from "@/lib/home-preview";
import { cn } from "@/lib/utils";

const DEFAULT_TAB_BANNER_COLOR = "#FFF0E6";

/** Draft hero for one tab (saved row or staged upload). */
interface TabHeroDraft {
  mediaType: MediaType;
  colorHex: string;
  mediaUrl: string;
  objectKey: string | null;
  fileName: string;
  fileSize: number;
  mimeType: string;
  isStaged: boolean;
}

/** Draft single banner for one tab. */
interface TabBannerDraft {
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

function emptyHeroDraft(): TabHeroDraft {
  return {
    mediaType: "color",
    colorHex: DEFAULT_HERO_COLOR,
    mediaUrl: "",
    objectKey: null,
    fileName: "",
    fileSize: 0,
    mimeType: "",
    isStaged: false,
  };
}

function heroDraftFromConfig(hero: HeroConfig): TabHeroDraft {
  return {
    mediaType: hero.mediaType,
    colorHex: hero.colorHex,
    mediaUrl: hero.mediaUrl,
    objectKey: hero.objectKey,
    fileName: hero.fileName,
    fileSize: hero.fileSize,
    mimeType: hero.mimeType,
    isStaged: false,
  };
}

function bannerDraftFromConfig(banner: HomeBanner): TabBannerDraft {
  const isColor = banner.media_type === "color";
  return {
    mediaType: banner.media_type,
    colorHex: isColor ? banner.color_hex ?? DEFAULT_TAB_BANNER_COLOR : DEFAULT_TAB_BANNER_COLOR,
    mediaUrl: banner.image_url,
    objectKey: banner.object_key || null,
    fileName: banner.file_name,
    fileSize: banner.file_size,
    mimeType: banner.mime_type,
    isActive: banner.is_active,
    isStaged: false,
  };
}

function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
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

/**
 * Per-tab customisation for the "User App" home screen: each tab can get its
 * own hero background (color or media) and its own single banner. Tabs without
 * a saved override keep using the global hero/banners from the page above.
 */
export default function HomeTabConfigPanel({
  onChange,
}: {
  /** Reports each tab's own hero/banner (saved + unsaved) to the preview. */
  onChange?: (styles: Record<string, PreviewTabStyle>) => void;
} = {}) {
  const [tabs, setTabs] = useState<HomeTab[]>([]);
  const [configs, setConfigs] = useState<Record<string, HomeTabConfig>>({});
  const [selectedTabId, setSelectedTabId] = useState<string | null>(null);
  const [hero, setHero] = useState<TabHeroDraft>(emptyHeroDraft);
  const [banner, setBanner] = useState<TabBannerDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<"hero" | "banner" | null>(null);

  const showMessage = (msg: string, isError: boolean) => {
    if (isError) setError(msg);
    else setSuccess(msg);
    setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 4000);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [tabsResult, configsResult] = await Promise.all([
        getHomeTabsAction(),
        getHomeTabConfigsAction(),
      ]);
      if (cancelled) return;
      if (tabsResult.ok && tabsResult.tabs) {
        setTabs(tabsResult.tabs);
      } else {
        setError(tabsResult.error || "Failed to load tabs.");
      }
      const cfgMap: Record<string, HomeTabConfig> = {};
      for (const cfg of configsResult.configs ?? []) {
        if (cfg.tabId) cfgMap[cfg.tabId] = cfg;
      }
      setConfigs(cfgMap);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectTab = useCallback(
    (tabId: string | null) => {
      setSelectedTabId(tabId);
      if (tabId === null) return;
      const cfg = configs[tabId];
      setHero(cfg ? heroDraftFromConfig(cfg.hero) : emptyHeroDraft());
      setBanner(cfg?.banner ? bannerDraftFromConfig(cfg.banner) : null);
    },
    [configs]
  );

  /** Returns a newly staged media descriptor or null on failure. */
  const stageFromFile = useCallback(
    async (file: File): Promise<StagedMedia | null> => {
      const dims =
        file.type.startsWith("image/") && file.type !== "image/gif"
          ? await readImageDimensions(file)
          : null;
      if (
        file.type.startsWith("image/") &&
        file.type !== "image/gif" &&
        !dims
      ) {
        showMessage("Could not read the image. Try a JPG, PNG or WebP file.", true);
        return null;
      }
      if (
        dims &&
        (dims.width < MIN_BANNER_WIDTH || dims.height < MIN_BANNER_HEIGHT)
      ) {
        showMessage(
          `Image must be at least ${MIN_BANNER_WIDTH}×${MIN_BANNER_HEIGHT}px. It is ${dims.width}×${dims.height}px.`,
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
    },
    []
  );

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = "";

      const target = uploadTarget;
      setUploadTarget(null);
      if (!target) return;

      const staged = await stageFromFile(file);
      if (!staged) return;

      if (target === "hero") {
        setHero((prev) => {
          if (prev.isStaged && prev.objectKey) {
            void discardStagedMediaAction(prev.objectKey);
          }
          return {
            mediaType: staged.mediaType,
            colorHex: prev.colorHex,
            mediaUrl: staged.mediaUrl,
            objectKey: staged.objectKey,
            fileName: staged.fileName,
            fileSize: staged.fileSize,
            mimeType: staged.mimeType,
            isStaged: true,
          };
        });
        showMessage("Hero media staged — press Save for this tab to publish.", false);
        return;
      }

      setBanner((prev) => {
        if (prev?.isStaged && prev.objectKey) {
          void discardStagedMediaAction(prev.objectKey);
        }
        return {
          mediaType: staged.mediaType,
          colorHex: prev?.colorHex ?? DEFAULT_TAB_BANNER_COLOR,
          mediaUrl: staged.mediaUrl,
          objectKey: staged.objectKey,
          fileName: staged.fileName,
          fileSize: staged.fileSize,
          mimeType: staged.mimeType,
          isActive: prev?.isActive ?? true,
          isStaged: true,
        };
      });
      showMessage("Banner media staged — press Save for this tab to publish.", false);
    },
    [uploadTarget, stageFromFile]
  );

  const removeBanner = useCallback(() => {
    setBanner((prev) => {
      if (prev?.isStaged && prev.objectKey) {
        void discardStagedMediaAction(prev.objectKey);
      }
      return null;
    });
  }, []);

  const removeHeroMedia = useCallback(() => {
    setHero((prev) => {
      if (prev.isStaged && prev.objectKey) {
        void discardStagedMediaAction(prev.objectKey);
      }
      return {
        ...prev,
        mediaType: "color",
        mediaUrl: "",
        objectKey: null,
        fileName: "",
        fileSize: 0,
        mimeType: "",
        isStaged: false,
      };
    });
  }, []);

  const handleSave = useCallback(async () => {
    if (!selectedTabId || saving) return;
    if (hero.mediaType === "color" && !normalizeHexColor(hero.colorHex)) {
      showMessage("Enter a valid hero HEX color (e.g. #FFF8F0).", true);
      return;
    }
    if (banner?.mediaType === "color" && !normalizeHexColor(banner.colorHex)) {
      showMessage("Enter a valid banner HEX color.", true);
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);
    const result = await saveHomeTabConfigAction(
      selectedTabId,
      {
        mediaType: hero.mediaType,
        colorHex: hero.mediaType === "color" ? hero.colorHex : undefined,
        objectKey: hero.objectKey ?? undefined,
        mediaUrl: hero.mediaUrl || undefined,
        fileName: hero.fileName || undefined,
        fileSize: hero.fileSize || undefined,
        mimeType: hero.mimeType || undefined,
      },
      banner
        ? {
            mediaType: banner.mediaType,
            colorHex: banner.mediaType === "color" ? banner.colorHex : undefined,
            objectKey: banner.objectKey ?? undefined,
            mediaUrl: banner.mediaUrl || undefined,
            fileName: banner.fileName || undefined,
            fileSize: banner.fileSize || undefined,
            mimeType: banner.mimeType || undefined,
            isActive: banner.isActive,
          }
        : null
    );
    setSaving(false);

    if (result.ok && result.config) {
      setConfigs(
        (prev) =>
          ({ ...prev, [selectedTabId]: result.config }) as Record<
            string,
            HomeTabConfig
          >
      );
      setHero(heroDraftFromConfig(result.config.hero));
      setBanner(
        result.config.banner ? bannerDraftFromConfig(result.config.banner) : null
      );
      showMessage("Saved — this tab now uses its own hero and banner.", false);
    } else {
      showMessage(result.error || "Save failed. Your changes are kept — please retry.", true);
    }
  }, [selectedTabId, saving, hero, banner]);

  const handleReset = useCallback(async () => {
    if (!selectedTabId || resetting) return;
    setConfirmReset(false);
    setResetting(true);
    const result = await resetHomeTabConfigAction(selectedTabId);
    setResetting(false);

    if (result.ok) {
      setConfigs(
        (prev) =>
          Object.fromEntries(
            Object.entries(prev).filter(([id]) => id !== selectedTabId)
          ) as Record<string, HomeTabConfig>
      );
      setHero(emptyHeroDraft());
      setBanner(null);
      showMessage("Reset — this tab now uses the global hero and banners.", false);
    } else {
      showMessage(result.error || "Reset failed. Please retry.", true);
    }
  }, [selectedTabId, resetting]);

  // Report saved per-tab overrides plus the tab being edited right now, so the
  // Live Preview shows exactly what the customer app would render.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    const emptyColors = {
      tabColor: "",
      tabsTextColor: "",
      locationIconColor: "",
      locationTextColor: "",
      iconButtonsColor: "",
    };
    const map: Record<string, PreviewTabStyle> = {};
    for (const [id, cfg] of Object.entries(configs)) {
      map[id] = {
        hero: {
          mediaType: cfg.hero.mediaType,
          colorHex: cfg.hero.colorHex,
          ...emptyColors,
          mediaUrl: cfg.hero.mediaUrl,
        },
        banner: cfg.banner
          ? {
              id: cfg.banner.id,
              mediaType: cfg.banner.media_type,
              colorHex: cfg.banner.color_hex,
              mediaUrl: cfg.banner.image_url,
            }
          : null,
      };
    }
    if (selectedTabId) {
      const hasSaved = Boolean(configs[selectedTabId]);
      const touched =
        hero.mediaType !== "color" || Boolean(hero.mediaUrl) || banner !== null;
      if (hasSaved || touched) {
        map[selectedTabId] = {
          hero: {
            mediaType: hero.mediaType,
            colorHex: hero.colorHex,
            ...emptyColors,
            mediaUrl: hero.mediaUrl,
          },
          banner: banner
            ? {
                id: selectedTabId,
                mediaType: banner.mediaType,
                colorHex: banner.colorHex,
                mediaUrl: banner.mediaUrl,
              }
            : null,
        };
      }
    }
    onChangeRef.current?.(map);
  }, [configs, selectedTabId, hero, banner]);

  const selectedConfig = selectedTabId ? configs[selectedTabId] : undefined;

  return (
    <div className="bg-white rounded-2xl border border-line p-6">
      <div className="mb-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center shrink-0">
          <Layers className="w-4 h-4 text-text-secondary" />
        </div>
        <div>
          <h3 className="text-[15px] font-semibold text-text-primary">
            Per-Tab Customisation
          </h3>
          <p className="text-sm text-text-secondary mt-1">
            Give each customer-app tab its own hero background and banner. Tabs
            without their own settings keep the global configuration above.
          </p>
        </div>
      </div>

      {error && (
        <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 text-sm mb-4">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-green-50 text-green-600 text-sm mb-4">
          <Check className="w-4 h-4 shrink-0" />
          {success}
        </div>
      )}

      {/* Tab chips */}
      {loading ? (
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-9 w-28 bg-surface rounded-full animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 mb-5">
          <button
            type="button"
            onClick={() => selectTab(null)}
            className={cn(
              "inline-flex items-center gap-2 px-4 h-9 rounded-full border text-[13px] font-semibold transition-colors",
              selectedTabId === null
                ? "border-brand bg-brand/5 text-brand"
                : "border-line text-text-secondary hover:border-line2 hover:text-ink"
            )}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-brand to-pink-500" />
            Default (Global)
          </button>
          {tabs.map((tab) => {
            const customized = Boolean(configs[tab.id]);
            const active = selectedTabId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={cn(
                  "relative inline-flex items-center gap-2 px-4 h-9 rounded-full border text-[13px] font-semibold transition-colors",
                  active
                    ? "border-brand bg-brand/5 text-brand"
                    : "border-line text-text-secondary hover:border-line2 hover:text-ink"
                )}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: tab.color ?? "#6E0B36" }}
                />
                {tab.name}
                {customized && (
                  <span
                    className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-brand border-2 border-white"
                    title="Has its own custom settings"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {selectedTabId === null ? (
        <div className="flex flex-col items-center justify-center py-10 text-center border border-dashed border-line rounded-xl">
          <Palette className="w-8 h-8 text-muted mb-3" />
          <p className="text-sm text-text-secondary max-w-md">
            Select a tab above to give it its own hero background and banner. The
            global configuration stays the fallback for every tab.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Hero editor */}
            <div className="rounded-2xl border border-line p-5">
              <div className="mb-4">
                <h4 className="text-sm font-semibold text-text-primary">
                  Hero background
                </h4>
                <p className="text-xs text-text-secondary mt-0.5">
                  What shows behind the location row and search bar for this tab.
                </p>
              </div>

              {/* Type segmented */}
              <div className="inline-flex rounded-full border border-line bg-surface3 p-1 mb-4">
                {MEDIA_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() =>
                      setHero((prev) => {
                        if (prev.isStaged && prev.objectKey) {
                          void discardStagedMediaAction(prev.objectKey);
                        }
                        return {
                          ...prev,
                          mediaType: type,
                          mediaUrl: type === "color" ? "" : prev.mediaUrl,
                          objectKey: type === "color" ? null : prev.objectKey,
                          fileName: type === "color" ? "" : prev.fileName,
                          fileSize: type === "color" ? 0 : prev.fileSize,
                          mimeType: type === "color" ? "" : prev.mimeType,
                          isStaged: type === "color" ? false : prev.isStaged,
                        };
                      })
                    }
                    className={cn(
                      "px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors",
                      hero.mediaType === type
                        ? "bg-brand text-white"
                        : "text-muted hover:text-ink"
                    )}
                  >
                    {MEDIA_LABELS[type]}
                  </button>
                ))}
              </div>

              {hero.mediaType === "color" ? (
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-lg border border-line shrink-0"
                    style={{ backgroundColor: hero.colorHex }}
                  />
                  <div className="flex-1">
                    <input
                      type="text"
                      value={hero.colorHex}
                      onChange={(e) =>
                        setHero((prev) => ({ ...prev, colorHex: e.target.value }))
                      }
                      placeholder="#FFF8F0"
                      className="w-full px-3 py-2 text-sm font-mono border rounded-lg bg-page outline-none focus:border-brand transition-colors"
                    />
                    <p className="text-[11px] text-muted mt-1">
                      Hero background color for this tab.
                    </p>
                  </div>
                  <input
                    type="color"
                    value={normalizeHexColor(hero.colorHex) ?? DEFAULT_HERO_COLOR}
                    onChange={(e) =>
                      setHero((prev) => ({ ...prev, colorHex: e.target.value }))
                    }
                    className="w-10 h-10 rounded-lg border border-line cursor-pointer"
                    aria-label="Pick hero color"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="w-20 h-14 rounded-lg overflow-hidden bg-surface3 border border-line shrink-0">
                    {hero.mediaUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={hero.mediaUrl}
                        alt="Hero media preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ImageIcon className="w-5 h-5 text-muted" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadTarget("hero");
                        fileInputRef.current?.click();
                      }}
                      disabled={uploading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-bold text-white bg-brand rounded-full hover:opacity-90 transition-all disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {uploading ? "Optimizing..." : hero.isStaged ? "Replace" : "Upload"}
                    </button>
                    <button
                      type="button"
                      onClick={removeHeroMedia}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-semibold text-red-600 bg-red-50 rounded-full hover:bg-red-100 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      Remove media
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Banner editor */}
            <div className="rounded-2xl border border-line p-5">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h4 className="text-sm font-semibold text-text-primary">Banner</h4>
                  <p className="text-xs text-text-secondary mt-0.5">
                    One banner below the search bar, for this tab only.
                  </p>
                </div>
                {banner && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={banner.isActive}
                    onClick={() =>
                      setBanner((prev) =>
                        prev ? { ...prev, isActive: !prev.isActive } : prev
                      )
                    }
                    className={cn(
                      "relative w-9 h-5 rounded-full transition-colors shrink-0",
                      banner.isActive ? "bg-brand" : "bg-line"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform",
                        banner.isActive && "translate-x-4"
                      )}
                    />
                  </button>
                )}
              </div>

              {!banner ? (
                <div className="flex flex-col items-center justify-center py-8 text-center border border-dashed border-line rounded-xl">
                  <p className="text-xs text-text-secondary mb-3">
                    No banner for this tab — the global banner(s) will show.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadTarget("banner");
                      fileInputRef.current?.click();
                    }}
                    disabled={uploading}
                    className="inline-flex items-center gap-2 px-4 py-2 text-[12.5px] font-bold text-white bg-brand rounded-full hover:opacity-90 transition-all disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {uploading ? "Optimizing..." : "Add a banner"}
                  </button>
                </div>
              ) : (
                <>
                  <div className="inline-flex rounded-full border border-line bg-surface3 p-1 mb-4">
                    {MEDIA_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() =>
                          setBanner((prev) => {
                            if (!prev) return prev;
                            if (prev.isStaged && prev.objectKey) {
                              void discardStagedMediaAction(prev.objectKey);
                            }
                            return {
                              ...prev,
                              mediaType: type,
                              mediaUrl: type === "color" ? "" : prev.mediaUrl,
                              objectKey: type === "color" ? null : prev.objectKey,
                              fileName: type === "color" ? "" : prev.fileName,
                              fileSize: type === "color" ? 0 : prev.fileSize,
                              mimeType: type === "color" ? "" : prev.mimeType,
                              isStaged: type === "color" ? false : prev.isStaged,
                            };
                          })
                        }
                        className={cn(
                          "px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors",
                          banner.mediaType === type
                            ? "bg-brand text-white"
                            : "text-muted hover:text-ink"
                        )}
                      >
                        {MEDIA_LABELS[type]}
                      </button>
                    ))}
                  </div>

                  {banner.mediaType === "color" ? (
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-lg border border-line shrink-0"
                        style={{ backgroundColor: banner.colorHex }}
                      />
                      <div className="flex-1">
                        <input
                          type="text"
                          value={banner.colorHex}
                          onChange={(e) =>
                            setBanner((prev) =>
                              prev ? { ...prev, colorHex: e.target.value } : prev
                            )
                          }
                          placeholder="#FFF0E6"
                          className="w-full px-3 py-2 text-sm font-mono border rounded-lg bg-page outline-none focus:border-brand transition-colors"
                        />
                        <p className="text-[11px] text-muted mt-1">
                          Banner color for this tab.
                        </p>
                      </div>
                      <input
                        type="color"
                        value={
                          normalizeHexColor(banner.colorHex) ?? DEFAULT_TAB_BANNER_COLOR
                        }
                        onChange={(e) =>
                          setBanner((prev) =>
                            prev ? { ...prev, colorHex: e.target.value } : prev
                          )
                        }
                        className="w-10 h-10 rounded-lg border border-line cursor-pointer"
                        aria-label="Pick banner color"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="w-20 h-14 rounded-lg overflow-hidden bg-surface3 border border-line shrink-0">
                        {banner.mediaUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={banner.mediaUrl}
                            alt="Banner media preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <ImageIcon className="w-5 h-5 text-muted" />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setUploadTarget("banner");
                            fileInputRef.current?.click();
                          }}
                          disabled={uploading}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-bold text-white bg-brand rounded-full hover:opacity-90 transition-all disabled:opacity-50"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {uploading ? "Optimizing..." : banner.isStaged ? "Replace" : "Upload"}
                        </button>
                        <button
                          type="button"
                          onClick={removeBanner}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-semibold text-red-600 bg-red-50 rounded-full hover:bg-red-100 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove banner
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 mt-5 flex-wrap">
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={!selectedConfig || resetting}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-red-600 bg-red-50 rounded-full hover:bg-red-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-4 h-4" />
              {resetting ? "Resetting..." : "Use global default"}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-ink rounded-full hover:shadow-lg hover:shadow-black/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? (
                <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? "Saving..." : "Save this tab"}
            </button>
          </div>
        </>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        onChange={handleFileChange}
        className="hidden"
      />

      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[8px]">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-pop">
            <h3 className="text-lg font-bold text-text-primary">
              Use the global default for this tab?
            </h3>
            <p className="text-sm text-text-secondary mt-2">
              The custom hero and banner for this tab will be removed. The global
              settings will show for this tab.
            </p>
            <div className="flex items-center gap-3 mt-6 justify-end">
              <button
                onClick={() => setConfirmReset(false)}
                className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleReset}
                className="px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
              >
                Reset tab
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
