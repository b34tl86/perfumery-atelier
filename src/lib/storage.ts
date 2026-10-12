/**
 * Storage key helper.
 *
 * Files are referenced under `attachments/{parentType}/{parentId}/{fileId}/{fileName}`.
 */
export function storageKey(
  parentType: string,
  parentId: string,
  fileId: string,
  fileName: string,
): string {
  return `attachments/${parentType}/${parentId}/${fileId}/${fileName}`;
}
