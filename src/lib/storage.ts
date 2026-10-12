import { neon } from "@neon/toolkit";

/**
 * Neon Object Storage wrapper.
 *
 * Files are stored under `attachments/{parentType}/{parentId}/{fileId}/{fileName}`.
 * Presigned URLs are generated for downloads so the bucket itself stays private.
 */

const BUCKET = "perfumery-attachments";

/** Build the storage key for a file. */
export function storageKey(
  parentType: string,
  parentId: string,
  fileId: string,
  fileName: string,
): string {
  return `attachments/${parentType}/${parentId}/${fileId}/${fileName}`;
}

function getStorage() {
  return neon.storage;
}

/** Upload a file buffer to object storage. */
export async function uploadFile(
  key: string,
  data: Buffer | Uint8Array,
  contentType: string,
): Promise<void> {
  const storage = getStorage();
  await storage.putObject(BUCKET, key, data, {
    contentType,
  });
}

/** Delete a file from object storage. */
export async function deleteFile(key: string): Promise<void> {
  const storage = getStorage();
  await storage.deleteObject(BUCKET, key);
}

/** Get a presigned download URL (valid for 1 hour). */
export async function getDownloadUrl(key: string): Promise<string> {
  const storage = getStorage();
  return storage.getSignedUrl(BUCKET, key, { expiresIn: 3600 });
}
