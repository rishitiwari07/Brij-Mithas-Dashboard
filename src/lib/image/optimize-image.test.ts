import assert from "node:assert";
import { test } from "node:test";
import sharp from "sharp";
import {
  DEFAULT_MAX_INPUT_BYTES,
  ImageOptimizationError,
  prepareOptimizedImage,
} from "./optimize-image.ts";
import { prepareImageUpload } from "./prepare-image-upload.ts";
import { newImageKey, storePreparedImage } from "./store-image.ts";

const MAX = 2400;

/** Deterministic photographic-ish noise so JPEG/WebP encoding is realistic. */
function noise(width: number, height: number, channels: 3 | 4): Buffer {
  const buffer = Buffer.alloc(width * height * channels);
  for (let i = 0; i < width * height; i += 1) {
    const x = i % width;
    const y = Math.floor(i / width);
    buffer[i * channels] = (x * 7 + y * 3) % 256;
    buffer[i * channels + 1] = (x * 3 + y * 11) % 256;
    buffer[i * channels + 2] = (x * 13 + y * 5) % 256;
    if (channels === 4) {
      buffer[i * channels + 3] = Math.round((x / width) * 255);
    }
  }
  return buffer;
}

async function jpeg(width: number, height: number): Promise<Buffer> {
  return sharp(noise(width, height, 3), {
    raw: { width, height, channels: 3 },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function pngWithAlpha(width: number, height: number): Promise<Buffer> {
  return sharp(noise(width, height, 4), {
    raw: { width, height, channels: 4 },
  })
    .png()
    .toBuffer();
}

async function animatedGif(): Promise<Buffer> {
  const width = 8;
  const height = 8;
  const frameHeight = height * 2;
  const raw = Buffer.alloc(width * frameHeight * 4, 0);
  for (let i = 0; i < width * frameHeight; i += 1) {
    const frame = i < width * height ? 0 : 1;
    raw[i * 4] = frame ? 0 : 255;
    raw[i * 4 + 2] = frame ? 255 : 0;
    raw[i * 4 + 3] = 255;
  }
  return sharp(raw, {
    raw: { width, height: frameHeight, channels: 4, pageHeight: height },
  })
    .gif({ loop: 0, delay: [100, 100] })
    .toBuffer();
}

async function animatedWebp(): Promise<Buffer> {
  const width = 8;
  const height = 8;
  const frameHeight = height * 2;
  const raw = Buffer.alloc(width * frameHeight * 4, 0);
  for (let i = 0; i < width * frameHeight; i += 1) {
    const frame = i < width * height ? 0 : 1;
    raw[i * 4] = frame ? 0 : 255;
    raw[i * 4 + 2] = frame ? 255 : 0;
    raw[i * 4 + 3] = 255;
  }
  return sharp(raw, {
    raw: { width, height: frameHeight, channels: 4, pageHeight: height },
  })
    .webp({ loop: 0, delay: [100, 100] })
    .toBuffer();
}

async function expectImageError(
  promise: Promise<unknown>,
  code: string
): Promise<void> {
  try {
    await promise;
    assert.fail(`expected ${code}, but the promise resolved`);
  } catch (error) {
    assert.ok(error instanceof ImageOptimizationError, "expected a typed image error");
    assert.equal(error.code, code);
  }
}

test("JPEG is converted to WebP", async () => {
  const input = await jpeg(1200, 800);
  const result = await prepareOptimizedImage(input, { originalName: "photo.jpg" });

  assert.equal(result.mimeType, "image/webp");
  assert.equal(result.extension, "webp");
  assert.equal(result.fileName, "photo.webp");
  assert.equal(result.sourceFormat, "jpeg");
  assert.equal(result.passedThrough, false);
  assert.ok(result.optimizedSize > 0);
  assert.equal(result.originalSize, input.length);

  const meta = await sharp(result.buffer).metadata();
  assert.equal(meta.format, "webp");
});

test("EXIF orientation is applied and EXIF metadata is stripped", async () => {
  const input = await sharp(noise(40, 20, 3), {
    raw: { width: 40, height: 20, channels: 3 },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();

  const source = await sharp(input).metadata();
  assert.equal(source.orientation, 6);

  const result = await prepareOptimizedImage(input, {
    originalName: "rotated.jpg",
  });
  assert.equal(result.width, 20);
  assert.equal(result.height, 40);

  const meta = await sharp(result.buffer).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.orientation, undefined);
  assert.equal(meta.exif, undefined);
});

test("PNG transparency is preserved in the WebP output", async () => {
  const input = await pngWithAlpha(640, 480);
  const result = await prepareOptimizedImage(input, { originalName: "alpha.png" });

  const meta = await sharp(result.buffer).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.hasAlpha, true);
});

test("WebP input is re-encoded as optimized WebP", async () => {
  const source = await sharp(await jpeg(1000, 700)).webp({ quality: 95 }).toBuffer();
  const result = await prepareOptimizedImage(source, { originalName: "source.webp" });

  const meta = await sharp(result.buffer).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(result.sourceFormat, "webp");
  assert.ok(result.optimizedSize <= result.originalSize);
});

test("AVIF is converted when the Sharp build supports it", async (t) => {
  let input: Buffer;
  try {
    input = await sharp(noise(320, 200, 3), {
      raw: { width: 320, height: 200, channels: 3 },
    })
      .avif({ quality: 80 })
      .toBuffer();
  } catch {
    t.skip("this Sharp build cannot encode/read AVIF");
    return;
  }

  const result = await prepareOptimizedImage(input, { originalName: "photo.avif" });
  const meta = await sharp(result.buffer).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(result.sourceFormat, "avif");
});

test("unsupported raster formats are rejected", async () => {
  const tiff = await sharp(noise(32, 32, 3), {
    raw: { width: 32, height: 32, channels: 3 },
  })
    .tiff()
    .toBuffer();

  await expectImageError(
    prepareOptimizedImage(tiff, { originalName: "file.tiff" }),
    "UNSUPPORTED_FORMAT"
  );
});

test("SVG is rejected instead of being rasterized", async () => {
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>'
  );
  await expectImageError(
    prepareOptimizedImage(svg, { originalName: "icon.svg" }),
    "SVG_NOT_SUPPORTED"
  );
});

test("corrupted image bytes are rejected", async () => {
  const valid = await pngWithAlpha(64, 64);
  await expectImageError(
    prepareOptimizedImage(valid.subarray(0, 24), { originalName: "broken.png" }),
    "CORRUPT_IMAGE"
  );
});

test("files above the input limit are rejected before decoding", async () => {
  const oversized = Buffer.alloc(DEFAULT_MAX_INPUT_BYTES + 1);
  await expectImageError(
    prepareOptimizedImage(oversized, { originalName: "huge.jpg" }),
    "INPUT_TOO_LARGE"
  );
});

test("empty files are rejected", async () => {
  await expectImageError(
    prepareOptimizedImage(Buffer.alloc(0), { originalName: "empty.jpg" }),
    "EMPTY_FILE"
  );
});

test("images larger than 2400x2400 are shrunk without changing aspect ratio", async () => {
  const input = await jpeg(3200, 1600);
  const result = await prepareOptimizedImage(input, { originalName: "wide.jpg" });

  assert.equal(result.width, MAX);
  assert.equal(result.height, 1200);
  const ratio = result.width / result.height;
  assert.ok(Math.abs(ratio - 2) < 0.01, `aspect ratio drifted: ${ratio}`);
});

test("smaller images are never enlarged", async () => {
  const input = await jpeg(300, 200);
  const result = await prepareOptimizedImage(input, { originalName: "small.jpg" });

  assert.equal(result.width, 300);
  assert.equal(result.height, 200);
});

test("the output name always ends in .webp", async () => {
  const input = await jpeg(100, 100);
  const result = await prepareOptimizedImage(input, {
    originalName: "../../My Photo.JPG",
  });

  assert.ok(result.fileName.endsWith(".webp"));
  assert.ok(!result.fileName.toLowerCase().endsWith(".jpg"));
  assert.equal(result.fileName.includes("/"), false);
});

test("browser MIME type and extension are not trusted", async () => {
  const input = await jpeg(100, 100);
  const file = new File([new Uint8Array(input).buffer as ArrayBuffer], "not-an-image.txt", {
    type: "application/octet-stream",
  });

  const prepared = await prepareImageUpload(file);
  assert.equal(prepared.ok, true);
  if (prepared.ok) {
    assert.equal(prepared.image.mimeType, "image/webp");
    assert.ok(prepared.image.fileName.endsWith(".webp"));
  }
});

test("per-flow size limits return the flow's message", async () => {
  const input = await jpeg(400, 400);
  const file = new File([new Uint8Array(input).buffer as ArrayBuffer], "photo.jpg", { type: "image/jpeg" });
  const prepared = await prepareImageUpload(file, {
    maxInputBytes: 100,
    tooLargeMessage: "Image must be 1 MB or smaller.",
  });

  assert.equal(prepared.ok, false);
  if (!prepared.ok) assert.equal(prepared.error, "Image must be 1 MB or smaller.");
});

test("static GIF is preserved in flows that advertise GIF", async () => {
  const input = await sharp(noise(16, 16, 4), {
    raw: { width: 16, height: 16, channels: 4 },
  })
    .gif()
    .toBuffer();
  const result = await prepareOptimizedImage(input, {
    originalName: "static.gif",
    allowAnimation: true,
  });

  assert.equal(result.passedThrough, true);
  assert.equal(result.mimeType, "image/gif");
  assert.equal(result.optimizedSize, input.length);
  assert.ok(result.buffer.equals(input));
});

test("static GIF becomes WebP in flows that only accept images", async () => {
  const input = await sharp(noise(16, 16, 4), {
    raw: { width: 16, height: 16, channels: 4 },
  })
    .gif()
    .toBuffer();
  const result = await prepareOptimizedImage(input, { originalName: "static.gif" });

  assert.equal(result.passedThrough, false);
  assert.equal(result.mimeType, "image/webp");
  const meta = await sharp(result.buffer).metadata();
  assert.equal(meta.format, "webp");
});

test("animated GIF is preserved when the flow allows animation", async () => {
  const input = await animatedGif();
  const result = await prepareOptimizedImage(input, {
    originalName: "anim.gif",
    allowAnimation: true,
  });

  assert.equal(result.passedThrough, true);
  assert.equal(result.mimeType, "image/gif");
  assert.equal(result.extension, "gif");
  assert.equal(result.optimizedSize, input.length);
  assert.ok(result.buffer.equals(input));
});

test("animated GIF is rejected when the flow only accepts static images", async () => {
  const input = await animatedGif();
  await expectImageError(
    prepareOptimizedImage(input, { originalName: "anim.gif" }),
    "ANIMATED_IMAGE"
  );
});

test("animated WebP is preserved as WebP when the flow allows animation", async () => {
  const input = await animatedWebp();
  const result = await prepareOptimizedImage(input, {
    originalName: "anim.webp",
    allowAnimation: true,
  });

  assert.equal(result.passedThrough, true);
  assert.equal(result.mimeType, "image/webp");
  assert.equal(result.extension, "webp");
  assert.ok(result.buffer.equals(input));
});

test("animated WebP is rejected when the flow only accepts static images", async () => {
  const input = await animatedWebp();
  await expectImageError(
    prepareOptimizedImage(input, { originalName: "anim.webp" }),
    "ANIMATED_IMAGE"
  );
});

test("static WebP is still optimized when the flow allows animation", async () => {
  const input = await sharp(await jpeg(800, 600)).webp({ quality: 95 }).toBuffer();
  const result = await prepareOptimizedImage(input, {
    originalName: "static.webp",
    allowAnimation: true,
  });

  assert.equal(result.passedThrough, false);
  assert.equal(result.mimeType, "image/webp");
  assert.equal(result.optimizedSize <= result.originalSize, true);
});

test("storage helper uploads exactly one WebP object with the correct content type", async () => {
  const image = await prepareOptimizedImage(await jpeg(200, 100), {
    originalName: "photo.jpg",
  });
  const uploaded: Array<{ key: string; body: Buffer; contentType: string }> = [];
  const removed: string[] = [];
  const storage = {
    upload: async (key: string, body: Buffer, contentType: string) => {
      uploaded.push({ key, body, contentType });
    },
    publicUrl: (key: string) => `https://cdn.example.com/${key}`,
    remove: async (key: string) => {
      removed.push(key);
    },
  };

  const stored = await storePreparedImage(storage, "items/test.webp", image);

  assert.equal(uploaded.length, 1);
  assert.equal(uploaded[0].key, "items/test.webp");
  assert.equal(uploaded[0].contentType, "image/webp");
  assert.equal(uploaded[0].body.equals(image.buffer), true);
  assert.equal(stored.url, "https://cdn.example.com/items/test.webp");
  assert.equal(stored.size, image.optimizedSize);
  assert.deepEqual(removed, []);
});

test("storage helper cleans up the uploaded object when the public URL fails", async () => {
  const image = await prepareOptimizedImage(await jpeg(120, 120), {
    originalName: "photo.jpg",
  });
  const removed: string[] = [];
  const storage = {
    upload: async () => {},
    publicUrl: () => {
      throw new Error("R2_PUBLIC_URL is not set");
    },
    remove: async (key: string) => {
      removed.push(key);
    },
  };

  await assert.rejects(
    storePreparedImage(storage, "items/orphan.webp", image),
    /R2_PUBLIC_URL is not set/
  );
  assert.deepEqual(removed, ["items/orphan.webp"]);
});

test("storage helper propagates an upload failure without pretending to clean up", async () => {
  const image = await prepareOptimizedImage(await jpeg(80, 80), {
    originalName: "photo.jpg",
  });
  const removed: string[] = [];
  const storage = {
    upload: async () => {
      throw new Error("network down");
    },
    publicUrl: (key: string) => key,
    remove: async (key: string) => {
      removed.push(key);
    },
  };

  await assert.rejects(
    storePreparedImage(storage, "items/failed.webp", image),
    /network down/
  );
  assert.deepEqual(removed, []);
});

test("image keys keep the existing folders and use the provided extension", () => {
  assert.equal(
    newImageKey("items", "webp", "abc"),
    "items/abc.webp"
  );
  assert.equal(
    newImageKey("home-banners/rid/section2-header/", "webp", "abc"),
    "home-banners/rid/section2-header/abc.webp"
  );
  assert.throws(() => newImageKey("items/../escape", "webp", "abc"));
  assert.throws(() => newImageKey("items", "../webp", "abc"));
});
