/**
 * R2-backed store used by every dashboard image upload flow.
 *
 * Server-only: `@/lib/r2` reads the storage credentials from the environment.
 */

import { deleteFile, publicFileUrl, uploadFile } from "@/lib/r2";
import type { OptimizedImage } from "./optimize-image.ts";
import {
  newImageKey,
  storePreparedImage,
  type ImageStorage,
  type StoredImage,
} from "./store-image.ts";

const r2ImageStorage: ImageStorage = {
  upload: uploadFile,
  publicUrl: publicFileUrl,
  remove: deleteFile,
};

/** Uploads the optimized bytes under `prefix` and returns the stored object. */
export async function uploadPreparedImageToR2(
  prefix: string,
  image: OptimizedImage
): Promise<StoredImage> {
  return storePreparedImage(r2ImageStorage, newImageKey(prefix, image.extension), image);
}
