import assert from "node:assert";
import {
  ALLOWED_MIME_TYPES,
  CAROUSEL_INTERVALS,
  DEFAULT_HERO_COLOR,
  MAX_BANNERS,
  MAX_MEDIA_BYTES,
  MIN_BANNER_HEIGHT,
  MIN_BANNER_WIDTH,
  bannerKeyPrefixForRestaurant,
  defaultCarouselSettings,
  isBannerKeyInRestaurant,
  mediaTypeFromMime,
  normalizeCarouselSettings,
  normalizeHexColor,
  validateMediaFile,
  validateSaveDraft,
  type SaveBannerInput,
  type SaveHeroInput,
} from "./home-banners-shared.ts";

// ── normalizeHexColor ──────────────────────────────────────────────────────
assert.equal(normalizeHexColor("#ffffff"), "#FFFFFF", "lowercase expands to uppercase");
assert.equal(normalizeHexColor(" #abc "), "#AABBCC", "3-digit form expands");
assert.equal(normalizeHexColor("#F12D35"), "#F12D35", "6-digit stays");
assert.equal(normalizeHexColor(""), null, "empty rejected");
assert.equal(normalizeHexColor("red"), null, "named color rejected");
assert.equal(normalizeHexColor("#FFF8F08"), null, "7-digit rejected");
assert.equal(normalizeHexColor("FFF8F0"), null, "missing # rejected");
assert.equal(normalizeHexColor("#GGGGGG"), null, "non-hex rejected");

// ── tenant key scoping ─────────────────────────────────────────────────────
const rid = "11111111-1111-4111-8111-111111111111";
const prefix = bannerKeyPrefixForRestaurant(rid);
assert.equal(prefix, `home-banners/${rid}/`);
assert.ok(isBannerKeyInRestaurant(`${prefix}abc123.jpg`, rid), "own prefix accepted");
assert.equal(
  isBannerKeyInRestaurant(`home-banners/22222222-2222-4222-8222-222222222222/abc.jpg`, rid),
  false,
  "another restaurant's prefix rejected"
);
assert.equal(
  isBannerKeyInRestaurant(`home-banners/abc.jpg`, rid),
  false,
  "legacy non-tenant key rejected for staging"
);
assert.equal(
  isBannerKeyInRestaurant(`http://example.com/${prefix}abc.jpg`, rid),
  false,
  "URL forms rejected"
);
assert.equal(isBannerKeyInRestaurant("", rid), false, "empty key rejected");

// ── media type mapping & validation ────────────────────────────────────────
assert.equal(mediaTypeFromMime("image/png"), "image");
assert.equal(mediaTypeFromMime("image/gif"), "gif");
assert.equal(mediaTypeFromMime("video/mp4"), null, "video no longer supported");
assert.equal(mediaTypeFromMime("application/pdf"), null);

assert.equal(validateMediaFile({ type: "image/png", size: 100 }), null, "png ok");
assert.equal(validateMediaFile({ type: "image/gif", size: 100 }), null, "gif ok");
assert.notEqual(
  validateMediaFile({ type: "video/mp4", size: 100 }),
  null,
  "mp4 rejected"
);
assert.notEqual(
  validateMediaFile({ type: "application/pdf", size: 100 }),
  null,
  "pdf rejected"
);
assert.ok(
  (validateMediaFile({ type: "image/png", size: MAX_MEDIA_BYTES.image + 1 }) ?? "").includes("3 MB"),
  "image over 3MB rejected"
);
assert.ok(
  (validateMediaFile({ type: "image/gif", size: MAX_MEDIA_BYTES.gif + 1 }) ?? "").includes("8 MB"),
  "gif over 8MB rejected"
);
assert.equal(validateMediaFile({ type: "image/png", size: 0 }), "No media file was selected.");

// ── save draft validation ──────────────────────────────────────────────────
const heroColor = (): SaveHeroInput => ({ mediaType: "color", colorHex: "#FFF8F0" });
const bannerSaved = (): SaveBannerInput => ({ id: "banner-1", mediaType: "color", colorHex: "#FFF0E6", isActive: true });
const bannerStagedImage = (): SaveBannerInput => ({
  mediaType: "image",
  objectKey: `${prefix}abc.jpg`,
  mediaUrl: `https://cdn.example.com/${prefix}abc.jpg`,
  fileName: "abc.jpg",
  fileSize: 1000,
  mimeType: "image/jpeg",
  isActive: true,
});

assert.equal(
  validateSaveDraft({ hero: heroColor(), banners: [bannerSaved()] }),
  null,
  "valid draft passes"
);
assert.ok(validateSaveDraft({ hero: { ...heroColor(), colorHex: "nope" }, banners: [] }), "bad hero color rejected");
assert.ok(
  validateSaveDraft({
    hero: { mediaType: "image", colorHex: "#FFF8F0" },
    banners: [],
  }),
  "hero media missing upload details rejected"
);
assert.ok(
  validateSaveDraft({
    hero: heroColor(),
    banners: Array.from({ length: MAX_BANNERS + 1 }, bannerSaved),
  }),
  "too many banners rejected"
);
assert.ok(
  validateSaveDraft({
    hero: heroColor(),
    banners: [{ ...bannerStagedImage(), mimeType: "image/gif", fileSize: 10 }],
  }),
  "mime/type mismatch rejected"
);

// ── constants sanity ───────────────────────────────────────────────────────
assert.equal(Object.keys(ALLOWED_MIME_TYPES).length, 6);
assert.equal(mediaTypeFromMime("image/avif"), "image");
assert.equal(MIN_BANNER_WIDTH, 640);
assert.equal(MIN_BANNER_HEIGHT, 240);
assert.equal(DEFAULT_HERO_COLOR, "#FFF8F0");

// ── carousel settings ────────────────────────────────────────────────────────
assert.deepEqual(
  defaultCarouselSettings(),
  {
    autoSlideEnabled: true,
    slideIntervalSeconds: 5,
    infiniteLoop: true,
    showIndicators: true,
  },
  "carousel defaults match the spec"
);
assert.deepEqual([...CAROUSEL_INTERVALS], [3, 5, 7, 10, 15], "allowed intervals");
assert.deepEqual(
  normalizeCarouselSettings({
    autoSlideEnabled: false,
    slideIntervalSeconds: 10,
    infiniteLoop: false,
    showIndicators: false,
  }),
  {
    autoSlideEnabled: false,
    slideIntervalSeconds: 10,
    infiniteLoop: false,
    showIndicators: false,
  },
  "valid settings kept as-is"
);
assert.deepEqual(
  normalizeCarouselSettings({
    autoSlideEnabled: "nope",
    slideIntervalSeconds: 4,
    infiniteLoop: "no",
    showIndicators: 0,
  }),
  defaultCarouselSettings(),
  "unknown/invalid values fall back to defaults"
);
assert.equal(
  normalizeCarouselSettings({ slideIntervalSeconds: "7" }).slideIntervalSeconds,
  7,
  "numeric string interval accepted"
);
assert.deepEqual(
  normalizeCarouselSettings(null),
  defaultCarouselSettings(),
  "missing settings fall back to defaults"
);

console.log("home-banners-shared.test.ts: all assertions passed");
