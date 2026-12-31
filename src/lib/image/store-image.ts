/**
 * Storage-agnostic helper that stores one already-optimized image and cleans
 * up the uploaded object if the public URL cannot be produced.
 *
 * Kept free of R2/Sharp imports so it can be unit tested with a fake adapter.
 */

import type { OptimizedImage } from "./optimize-image.ts";

export interface ImageStorage {
  upload(key: string, body: Buffer, contentType: string): Promise<unknown>;
  publicUrl(key: string): string;
  remove(key: string): Promise<unknown>;
}

export interface StoredImage {
  key: string;
  url: string;
  size: number;
  mimeType: string;
  fileName: string;
}

const EXTENSION_RE = /^[a-z0-9]+$/;

/**
 * Keeps the existing folder layout (`items/`, `category-banners/...`,
 * `home-banners/<restaurant>/...`) and only replaces the extension.
 */
export function newImageKey(
  prefix: string,
  extension: string,
  id: string = crypto.randomUUID()
): string {
  const cleanPrefix = prefix.replace(/^\/+|\/+$/g, "");
  const cleanExt = extension.toLowerCase();
  if (!cleanPrefix || cleanPrefix.includes("..")) {
    throw new Error("Invalid image key prefix");
  }
  if (!EXTENSION_RE.test(cleanExt)) {
    throw new Error("Invalid image extension");
  }
  if (!id || id.includes("/") || id.includes("..")) {
    throw new Error("Invalid image id");
  }
  return `${cleanPrefix}/${id}.${cleanExt}`;
}

export async function storePreparedImage(
  storage: ImageStorage,
  key: string,
  image: OptimizedImage
): Promise<StoredImage> {
  await storage.upload(key, image.buffer, image.mimeType);

  try {
    return {
      key,
      url: storage.publicUrl(key),
      size: image.optimizedSize,
      mimeType: image.mimeType,
      fileName: image.fileName,
    };
  } catch (error) {
    // The object exists but nothing can reference it — remove it instead of
    // leaving an orphan behind.
    await storage.remove(key).catch(() => {});
    throw error;
  }
}
