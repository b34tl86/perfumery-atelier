"use server";

import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import { attachments } from "@/db/schema";
import { storageKey, uploadFile, deleteFile, getDownloadUrl } from "@/lib/storage";

function uid() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 20);
}

/** Maximum file size: 25 MB. */
const MAX_FILE_SIZE = 25 * 1024 * 1024;

/** Upload a file and create an attachment record. */
export async function uploadAttachment(formData: FormData) {
  await requireSession();
  const file = formData.get("file") as File | null;
  const parentType = (formData.get("parentType") as string) || "formula";
  const parentId = formData.get("parentId") as string;
  const label = (formData.get("label") as string) || null;

  if (!file || !parentId) {
    return { ok: false, error: "Missing file or parent ID" };
  }
  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: "File too large. Maximum is 25 MB." };
  }

  const id = uid();
  const key = storageKey(parentType, parentId, id, file.name);

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    await uploadFile(key, buffer, file.type || "application/octet-stream");

    await getDb().insert(attachments).values({
      id,
      parentType,
      parentId,
      fileName: file.name,
      fileType: file.type || "application/octet-stream",
      fileSize: file.size,
      storageKey: key,
      label,
    });

    revalidatePath("/formulas");
    revalidatePath("/ingredients");
    return { ok: true, id };
  } catch (err) {
    console.error("uploadAttachment failed:", err);
    return { ok: false, error: "Upload failed. Please try again." };
  }
}

/** Delete an attachment and its stored file. */
export async function deleteAttachment(id: string) {
  await requireSession();
  const db = getDb();
  const rows = await db.select().from(attachments).where(eq(attachments.id, id));
  const row = rows[0];
  if (!row) return { ok: false, error: "Not found" };

  try {
    await deleteFile(row.storageKey);
  } catch {
    // Storage deletion is best-effort; the DB record is the source of truth.
  }

  await db.delete(attachments).where(eq(attachments.id, id));
  revalidatePath("/formulas");
  revalidatePath("/ingredients");
  return { ok: true };
}

/** List attachments for a given parent. */
export async function listAttachments(
  parentType: string,
  parentId: string,
) {
  await requireSession();
  const db = getDb();
  return db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.parentType, parentType),
        eq(attachments.parentId, parentId),
      ),
    )
    .orderBy(attachments.createdAt);
}

/** Generate a presigned download URL for an attachment. */
export async function getAttachmentDownloadUrl(id: string) {
  await requireSession();
  const db = getDb();
  const rows = await db.select().from(attachments).where(eq(attachments.id, id));
  const row = rows[0];
  if (!row) return { ok: false as const, error: "Not found" };

  try {
    const url = await getDownloadUrl(row.storageKey);
    return { ok: true as const, url, fileName: row.fileName };
  } catch {
    return { ok: false as const, error: "Could not generate download link." };
  }
}
