/**
 * File → validated → optimized WebP, with user-friendly errors.
 *
 * Server-only. The returned buffer is exactly what should be stored; callers
 * must use `image.mimeType`, `image.extension` and `image.optimizedSize` for
 * the storage key and database row instead of the values the browser sent.
 */

import {
  DEFAULT_MAX_INPUT_BYTES,
  ImageOptimizationError,
  prepareOptimizedImage,
  type OptimizedImage,
} from "./optimize-image.ts";

export interface PrepareImageOptions {
  /** Per-flow limit (e.g. 1 MB for product photos). Defaults to 15 MB. */
  maxInputBytes?: number;
  /** Store animated GIF/WebP unchanged instead of flattening it. */
  allowAnimation?: boolean;
  emptyMessage?: string;
  tooLargeMessage?: string;
}

export type PrepareImageResult =
  | { ok: true; image: OptimizedImage }
  | { ok: false; error: string };

export async function prepareImageUpload(
  file: File,
  options: PrepareImageOptions = {}
): Promise<PrepareImageResult> {
  if (!file || file.size <= 0) {
    return {
      ok: false,
      error: options.emptyMessage ?? "No image file was received.",
    };
  }

  const maxInputBytes = options.maxInputBytes ?? DEFAULT_MAX_INPUT_BYTES;
  if (file.size > maxInputBytes) {
    return {
      ok: false,
      error:
        options.tooLargeMessage ??
        `Image must be ${Math.round(maxInputBytes / 1024 / 1024)} MB or smaller.`,
    };
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(await file.arrayBuffer());
  } catch {
    return {
      ok: false,
      error: "The image file could not be read. Please try again.",
    };
  }

  try {
    const image = await prepareOptimizedImage(buffer, {
      originalName: file.name,
      maxInputBytes,
      allowAnimation: options.allowAnimation,
    });
    return { ok: true, image };
  } catch (error) {
    if (error instanceof ImageOptimizationError) {
      return { ok: false, error: error.message };
    }
    // Never leak Sharp/storage internals to the browser.
    console.error(
      "[IMAGE OPTIMIZE] unexpected failure",
      error instanceof Error ? error.name : "unknown"
    );
    return {
      ok: false,
      error: "Image could not be processed. Please try a different file.",
    };
  }
}
