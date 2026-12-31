/**
 * Server-side image normalization for every dashboard upload.
 *
 * This module imports Sharp, so it must only ever be imported from server
 * code (server actions, route handlers, scripts). A client component that
 * imports it will fail the Next.js build rather than ship Sharp to the browser.
 *
 * The browser-declared MIME type, file extension and the original encoding are
 * never trusted: Sharp reads the actual bytes and the detected format decides
 * whether the file is an image and what it is converted to.
 */

import sharp from "sharp";

export const DEFAULT_WEBP_QUALITY = 80;
export const DEFAULT_WEBP_EFFORT = 4;
export const DEFAULT_MAX_DIMENSION = 2400;
export const DEFAULT_MAX_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB
export const DEFAULT_MAX_PIXELS = 50_000_000; // 50 MP ≈ 200 MB RGBA decoded
export const MAX_CONCURRENT_OPTIMIZATIONS = 2;

export type ImageErrorCode =
  | "EMPTY_FILE"
  | "INPUT_TOO_LARGE"
  | "UNSUPPORTED_FORMAT"
  | "SVG_NOT_SUPPORTED"
  | "ANIMATED_IMAGE"
  | "CORRUPT_IMAGE"
  | "DIMENSIONS_TOO_LARGE"
  | "PROCESSING_FAILED";

/** An expected validation/processing failure with a safe, user-facing message. */
export class ImageOptimizationError extends Error {
  readonly code: ImageErrorCode;

  constructor(code: ImageErrorCode, message: string) {
    super(message);
    this.name = "ImageOptimizationError";
    this.code = code;
  }
}

export interface OptimizedImage {
  /** Encoded bytes that are stored (WebP, or the untouched original). */
  buffer: Buffer;
  mimeType: string;
  extension: string;
  fileName: string;
  /** Dimensions of the stored file. */
  width: number;
  height: number;
  /** Dimensions of the uploaded file before resizing / EXIF rotation. */
  originalWidth: number;
  originalHeight: number;
  originalSize: number;
  optimizedSize: number;
  savedBytes: number;
  /** One decimal place; may be negative if the WebP encode grew a tiny file. */
  savedPercent: number;
  /** True when animation forced the original bytes to be stored unchanged. */
  passedThrough: boolean;
  sourceFormat: string;
}

export interface OptimizeImageOptions {
  quality?: number;
  effort?: number;
  maxWidth?: number;
  maxHeight?: number;
  maxPixels?: number;
  maxInputBytes?: number;
  originalName?: string;
  /**
   * When true, GIF inputs (static or animated) and animated WebP inputs are
   * stored unchanged instead of being flattened to a single frame. Animated
   * AVIF is always rejected (it cannot be stored as WebP without flattening).
   * Static non-GIF inputs are still converted.
   */
  allowAnimation?: boolean;
}

interface InspectedImage {
  metadata: SharpMetadata;
  sourceFormat: string;
  extension: string;
  mimeType: string;
  width: number;
  height: number;
  animated: boolean;
}

type SharpMetadata = Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;

const EXTENSION_BY_FORMAT: Record<string, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  gif: "gif",
};

const MIME_BY_FORMAT: Record<string, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

function clampInt(value: number | undefined, min: number, max: number, fallback: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** A safe base name: no paths, no query strings, no characters R2 dislikes. */
function safeStem(name: string | undefined): string {
  const leaf = (name ?? "image")
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.trim();
  const stem = (leaf ?? "image")
    .replace(/\.[^./]*$/, "")
    .replace(/[^\w.\- ]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 100);
  return stem || "image";
}

function fileNameFor(name: string | undefined, extension: string): string {
  return `${safeStem(name)}.${extension}`;
}

/**
 * Reads the real format and dimensions. `limitInputPixels: false` is safe here
 * because metadata parsing does not decode the full raster; the pixel limit is
 * enforced immediately afterwards, before any decode happens.
 */
async function inspectImage(
  input: Buffer,
  maxPixels: number
): Promise<InspectedImage> {
  let metadata: SharpMetadata;
  try {
    metadata = await sharp(input, {
      limitInputPixels: false,
      failOn: "error",
    }).metadata();
  } catch {
    throw new ImageOptimizationError(
      "CORRUPT_IMAGE",
      "That file is not a valid image or is corrupted."
    );
  }

  const format = metadata.format ?? "";
  const isAvif = format === "heif" && metadata.mediaType === "image/avif";

  if (format === "svg") {
    throw new ImageOptimizationError(
      "SVG_NOT_SUPPORTED",
      "SVG files are not converted. Upload a JPG, PNG, WebP or AVIF image."
    );
  }

  if (!EXTENSION_BY_FORMAT[format] && !isAvif) {
    throw new ImageOptimizationError(
      "UNSUPPORTED_FORMAT",
      "Unsupported image format. Use JPG, PNG, WebP or AVIF."
    );
  }

  const width = Number(metadata.width ?? 0);
  const height = Number(metadata.height ?? 0);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new ImageOptimizationError(
      "CORRUPT_IMAGE",
      "That file is not a valid image or is corrupted."
    );
  }

  // EXIF orientation can swap width/height; the oriented bounds are what the
  // browser (and the customer app) actually shows.
  const orientedWidth = Number(metadata.autoOrient?.width ?? width);
  const orientedHeight = Number(metadata.autoOrient?.height ?? height);
  const pixels = orientedWidth * orientedHeight;
  if (pixels > maxPixels) {
    throw new ImageOptimizationError(
      "DIMENSIONS_TOO_LARGE",
      `Image dimensions are too large. Please use an image under ${Math.round(
        maxPixels / 1_000_000
      )} megapixels.`
    );
  }

  const pages = Number(metadata.pages ?? 1);
  const sourceFormat = isAvif ? "avif" : format;

  return {
    metadata,
    sourceFormat,
    extension: isAvif ? "avif" : EXTENSION_BY_FORMAT[format],
    mimeType: isAvif ? "image/avif" : MIME_BY_FORMAT[format],
    width: orientedWidth,
    height: orientedHeight,
    animated: pages > 1,
  };
}

// At most two Sharp jobs run at once. Sharp itself uses a thread pool, so more
// concurrent jobs mainly add memory pressure rather than throughput.
const waiters: Array<() => void> = [];
let activeJobs = 0;

async function withOptimizationSlot<T>(job: () => Promise<T>): Promise<T> {
  if (activeJobs >= MAX_CONCURRENT_OPTIMIZATIONS) {
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  activeJobs += 1;
  try {
    return await job();
  } finally {
    activeJobs -= 1;
    waiters.shift()?.();
  }
}

function validateInput(input: Buffer, maxInputBytes: number): void {
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new ImageOptimizationError("EMPTY_FILE", "The selected file is empty.");
  }
  if (input.length > maxInputBytes) {
    throw new ImageOptimizationError(
      "INPUT_TOO_LARGE",
      `Image must be ${Math.round(maxInputBytes / 1024 / 1024)} MB or smaller.`
    );
  }
}

function resultFrom(
  buffer: Buffer,
  original: Buffer,
  width: number,
  height: number,
  inspected: InspectedImage,
  options: {
    mimeType: string;
    extension: string;
    originalName?: string;
    passedThrough: boolean;
  }
): OptimizedImage {
  const savedBytes = original.length - buffer.length;
  return {
    buffer,
    mimeType: options.mimeType,
    extension: options.extension,
    fileName: fileNameFor(options.originalName, options.extension),
    width,
    height,
    originalWidth: inspected.width,
    originalHeight: inspected.height,
    originalSize: original.length,
    optimizedSize: buffer.length,
    savedBytes,
    savedPercent:
      original.length > 0
        ? Math.round((savedBytes / original.length) * 1000) / 10
        : 0,
    passedThrough: options.passedThrough,
    sourceFormat: inspected.sourceFormat,
  };
}

async function encodeWebp(
  input: Buffer,
  inspected: InspectedImage,
  options: OptimizeImageOptions
): Promise<OptimizedImage> {
  const maxPixels = options.maxPixels ?? DEFAULT_MAX_PIXELS;
  const maxWidth = options.maxWidth ?? DEFAULT_MAX_DIMENSION;
  const maxHeight = options.maxHeight ?? DEFAULT_MAX_DIMENSION;
  const quality = clampInt(options.quality, 1, 100, DEFAULT_WEBP_QUALITY);
  const effort = clampInt(options.effort, 0, 6, DEFAULT_WEBP_EFFORT);

  return withOptimizationSlot(async () => {
    try {
      const { data, info } = await sharp(input, {
        limitInputPixels: maxPixels,
        failOn: "error",
      })
        .rotate() // apply EXIF orientation
        .resize({
          width: maxWidth,
          height: maxHeight,
          fit: "inside",
          withoutEnlargement: true,
          fastShrinkOnLoad: true,
        })
        .webp({
          quality,
          effort,
          alphaQuality: 100,
          smartSubsample: true,
        })
        .toBuffer({ resolveWithObject: true });

      if (!data.length || !info.width || !info.height) {
        throw new ImageOptimizationError(
          "PROCESSING_FAILED",
          "Image could not be optimized. Please try a different file."
        );
      }

      return resultFrom(data, input, info.width, info.height, inspected, {
        mimeType: "image/webp",
        extension: "webp",
        originalName: options.originalName,
        passedThrough: false,
      });
    } catch (error) {
      if (error instanceof ImageOptimizationError) throw error;
      throw new ImageOptimizationError(
        "PROCESSING_FAILED",
        "Image could not be optimized. Please try a different file."
      );
    }
  });
}

/**
 * Converts one image to WebP.
 *
 * - JPEG, PNG, static GIF, static WebP and AVIF → WebP
 * - Aspect ratio is preserved; images are only shrunk when larger than the
 *   configured bounds, never enlarged and never cropped.
 * - EXIF orientation is applied, then all metadata is stripped.
 * - Transparency is preserved via the WebP alpha channel.
 */
export async function optimizeImageToWebp(
  input: Buffer,
  options: OptimizeImageOptions = {}
): Promise<OptimizedImage> {
  validateInput(input, options.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES);
  const inspected = await inspectImage(
    input,
    options.maxPixels ?? DEFAULT_MAX_PIXELS
  );

  if (inspected.animated) {
    throw new ImageOptimizationError(
      "ANIMATED_IMAGE",
      "Animated images can't be converted to a static WebP. Upload a static image instead."
    );
  }

  return encodeWebp(input, inspected, options);
}

/**
 * Upload-facing entry point.
 *
 * Animated images are never flattened silently. When the upload flow supports
 * animation (`allowAnimation`), GIF and animated WebP keep their exact bytes;
 * animated AVIF is rejected because it cannot be stored as WebP without
 * flattening. Every other supported format is converted to WebP.
 */
export async function prepareOptimizedImage(
  input: Buffer,
  options: OptimizeImageOptions = {}
): Promise<OptimizedImage> {
  const maxInputBytes = options.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES;
  const maxPixels = options.maxPixels ?? DEFAULT_MAX_PIXELS;

  validateInput(input, maxInputBytes);
  const inspected = await inspectImage(input, maxPixels);

  const canPassThrough =
    options.allowAnimation === true &&
    (inspected.sourceFormat === "gif" ||
      (inspected.sourceFormat === "webp" && inspected.animated));

  if (canPassThrough) {
    // GIF (static or animated) and animated WebP keep their exact bytes in
    // flows that advertise animation, so timing and colours are untouched.
    return resultFrom(
      input,
      input,
      inspected.width,
      inspected.height,
      inspected,
      {
        mimeType: inspected.mimeType,
        extension: inspected.extension,
        originalName: options.originalName,
        passedThrough: true,
      }
    );
  }

  if (inspected.animated) {
    throw new ImageOptimizationError(
      "ANIMATED_IMAGE",
      "Animated images aren't supported here. Upload a static JPG, PNG, WebP or AVIF image."
    );
  }

  return encodeWebp(input, inspected, options);
}
