"use server";

import { eq, and, like, not } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import { attachments } from "@/db/schema";
import { storageKey } from "@/lib/storage";
import { attachmentMime, checkAttachment, safeFileName } from "@/lib/attachmentRules";

function uid() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 20);
}

/** Upload a file (PDF, image, doc) and save attachment record. */
export async function uploadAttachment(formData: FormData) {
  await requireSession();
  const file = formData.get("file");
  const parentType = String(formData.get("parentType") ?? "formula");
  const parentId = String(formData.get("parentId") ?? "");
  const label = String(formData.get("label") ?? "").trim() || null;

  if (!(file instanceof File)) {
    return { ok: false, error: "Choose a file to attach." };
  }
  const check = checkAttachment({ name: file.name, size: file.size, parentType, parentId });
  if (!check.ok) return check;
  const fileName = safeFileName(file.name);

  const id = uid();
  const key = storageKey(parentType, parentId, id, fileName);

  try {
    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const mime = attachmentMime(fileName);
    const base64 = buffer.toString("base64");
    const dataUrl = `data:${mime};base64,${base64}`;

    await getDb().insert(attachments).values({
      id,
      parentType,
      parentId,
      fileName,
      fileType: mime,
      fileSize: file.size,
      storageKey: key,
      dataUrl,
      label,
    });

    revalidatePath("/formulas");
    revalidatePath("/accords");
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
        // A material's photo is kept here too, but it has its own place in the window.
        not(like(attachments.id, "photo-%")),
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
