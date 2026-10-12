"use server";

import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import { attachments } from "@/db/schema";
import { storageKey } from "@/lib/storage";

function uid() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 20);
}

/** Maximum document file size: 15 MB. */
const MAX_FILE_SIZE = 15 * 1024 * 1024;

/** Upload a file (PDF, image, doc) and save attachment record. */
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
    return { ok: false, error: "File too large. Maximum is 15 MB." };
  }

  const id = uid();
  const key = storageKey(parentType, parentId, id, file.name);

  try {
    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const mime = file.type || "application/octet-stream";
    const base64 = buffer.toString("base64");
    const dataUrl = `data:${mime};base64,${base64}`;

    await getDb().insert(attachments).values({
      id,
      parentType,
      parentId,
      fileName: file.name,
      fileType: mime,
      fileSize: file.size,
      storageKey: key,
      dataUrl,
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

/** Delete an attachment. */
export async function deleteAttachment(id: string) {
  await requireSession();
  const db = getDb();
  await db.delete(attachments).where(eq(attachments.id, id));
  revalidatePath("/formulas");
  revalidatePath("/ingredients");
  return { ok: true };
}

/** List attachments for a given parent record (formula or ingredient). */
export async function listAttachments(
  parentType: string,
  parentId: string,
) {
  await requireSession();
  const db = getDb();
  return db
    .select({
      id: attachments.id,
      parentType: attachments.parentType,
      parentId: attachments.parentId,
      fileName: attachments.fileName,
      fileType: attachments.fileType,
      fileSize: attachments.fileSize,
      storageKey: attachments.storageKey,
      label: attachments.label,
      createdAt: attachments.createdAt,
    })
    .from(attachments)
    .where(
      and(
        eq(attachments.parentType, parentType),
        eq(attachments.parentId, parentId),
      ),
    )
    .orderBy(attachments.createdAt);
}

/** Retrieve data download URL or data URI for an attachment. */
export async function getAttachmentDownloadUrl(id: string) {
  await requireSession();
  const db = getDb();
  const rows = await db.select().from(attachments).where(eq(attachments.id, id));
  const row = rows[0];
  if (!row) return { ok: false as const, error: "Not found" };

  if (row.dataUrl) {
    return { ok: true as const, url: row.dataUrl, fileName: row.fileName };
  }

  return { ok: false as const, error: "File content not available." };
}
