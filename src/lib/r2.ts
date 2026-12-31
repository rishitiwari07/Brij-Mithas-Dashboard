import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const r2 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
  // Fail fast instead of hanging a save: the credentials are scoped to the one
  // bucket, and on the default settings a request the token may not make (e.g.
  // ListBuckets) retries until the platform gives up on the whole request.
  maxAttempts: 2,
  requestHandler: { connectionTimeout: 5000, requestTimeout: 15000 },
});

const BUCKET = process.env.R2_BUCKET_NAME!;

// Public read base for the bucket — the managed r2.dev URL of `brij-mithas`
// (enabled 2026-09-16), so an uploaded object can be linked without signing it.
const PUBLIC_URL = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");

/** Permanent, publicly readable URL for an object already in the bucket. */
export function publicFileUrl(key: string) {
  if (!PUBLIC_URL) throw new Error("R2_PUBLIC_URL is not set");
  return `${PUBLIC_URL}/${key}`;
}

export async function uploadFile(key: string, body: Buffer, contentType: string) {
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: body,
    ContentType: contentType,
    // Object keys are UUID-based and never overwritten, so the content is
    // immutable. Caching for a year keeps the dashboard and apps fast.
    CacheControl: "public, max-age=31536000, immutable",
  });
  return r2.send(command);
}

export async function getFileUrl(key: string, expiresIn = 3600) {
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: key });
  return getSignedUrl(r2, command, { expiresIn });
}

export async function deleteFile(key: string) {
  const command = new DeleteObjectCommand({ Bucket: BUCKET, Key: key });
  return r2.send(command);
}

export async function listFiles(prefix = "", maxKeys = 100) {
  const command = new ListObjectsV2Command({
    Bucket: BUCKET,
    Prefix: prefix,
    MaxKeys: maxKeys,
  });
  return r2.send(command);
}

export async function fileExists(key: string) {
  try {
    const command = new HeadObjectCommand({ Bucket: BUCKET, Key: key });
    await r2.send(command);
    return true;
  } catch {
    return false;
  }
}

export { r2, BUCKET, PUBLIC_URL };
