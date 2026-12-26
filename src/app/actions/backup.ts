"use server";

import { gunzipSync, gzipSync } from "node:zlib";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { buildBackup, parseBackup, photosIn, planRestore, splitPhotos, type Backup } from "@/lib/backup";
import { listPhotos, readBenchTables, readPhotos, writeRestore } from "@/lib/backupStore";

/** The word that has to be typed before a restore writes anything. */
const RESTORE_WORD = "RESTORE";

/** A hosted response may carry 4.5 MB; the file travels as base64 inside one. */
const MAX_DOWNLOAD_CHARS = 4_000_000;
/** A hosted request may carry 4.5 MB, and a file must also fit in memory once unpacked. */
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 200 * 1024 * 1024;

export type BackupDownload =
  | { ok: true; fileName: string; base64: string; includesFiles: boolean }
  | { ok: false; tooLarge: boolean; error: string };

const fileStamp = (now: Date) => now.toISOString().slice(0, 16).replace("T", "-").replace(":", "");

/** The whole bench, except material photos, as one compressed file. Reads only. */
export async function createBackup(includeFiles: boolean): Promise<BackupDownload> {
  await requireSession();
  try {
    const now = new Date();
    const backup = buildBackup(await readBenchTables(), { now, includeFiles });
    const base64 = gzipSync(JSON.stringify(backup)).toString("base64");
    if (base64.length > MAX_DOWNLOAD_CHARS) {
      return {
        ok: false,
        tooLarge: true,
        error: includeFiles
          ? "The backup is too large to download in one piece with pictures and documents in it."
          : "The backup is too large to download in one piece.",
      };
    }
    return { ok: true, fileName: `atelier-backup-${fileStamp(now)}${includeFiles ? "" : "-no-files"}.json.gz`, base64, includesFiles: includeFiles };
  } catch (err) {
    console.error("createBackup failed:", err);
    return { ok: false, tooLarge: false, error: "The backup could not be made. Nothing was changed." };
  }
}

/** Which photos go in which file: all of them, or only those named. Reads only. */
export async function listPhotoFiles(ids?: string[]): Promise<string[][]> {
  await requireSession();
  return splitPhotos(await listPhotos(ids?.map(String)));
}

/** One numbered file of photos, from the list above. Reads only. */
export async function createPhotoBackup(ids: string[], part: number, of: number): Promise<BackupDownload> {
  await requireSession();
  try {
    const now = new Date();
    const backup = buildBackup({ attachments: await readPhotos(ids.map(String)) }, { now, includeFiles: true });
    const base64 = gzipSync(JSON.stringify(backup)).toString("base64");
    if (base64.length > MAX_DOWNLOAD_CHARS) return { ok: false, tooLarge: true, error: "These photos are too large to download in one piece." };
    return { ok: true, fileName: `atelier-photos-${fileStamp(now)}-${Number(part)}-of-${Number(of)}.json.gz`, base64, includesFiles: true };
  } catch (err) {
    console.error("createPhotoBackup failed:", err);
    return { ok: false, tooLarge: false, error: "The photos could not be downloaded. Nothing was changed." };
  }
}

type ReadFile = { ok: true; backup: Backup } | { ok: false; error: string };

async function readBackupFile(formData: FormData): Promise<ReadFile> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a backup file." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "That file is too large to be read here. The limit is 4 MB." };
  const bytes = Buffer.from(await file.arrayBuffer());
  let text: string;
  try {
    // A backup is gzip; one that somebody unpacked by hand is accepted too.
    const packed = bytes[0] === 0x1f && bytes[1] === 0x8b;
    text = (packed ? gunzipSync(bytes, { maxOutputLength: MAX_UNPACKED_BYTES }) : bytes).toString("utf8");
  } catch {
    return { ok: false, error: "That file could not be opened. It may be damaged." };
  }
  return parseBackup(text);
}

export type RestorePreview =
  | {
      ok: true;
      createdAt: string;
      includesFiles: boolean;
      total: number;
      /** The photos in the file, so those the bench has now can be saved before they are replaced. */
      photoIds: string[];
      /** The file holds photos and nothing else. */
      photosOnly: boolean;
      tables: { name: string; label: string; add: number; change: number; same: number; skip: number }[];
    }
  | { ok: false; error: string };

/** What restoring this file would do. Reads only; nothing is written. */
export async function previewRestore(formData: FormData): Promise<RestorePreview> {
  await requireSession();
  const read = await readBackupFile(formData);
  if (!read.ok) return read;
  try {
    const photos = photosIn(read.backup);
    const plan = planRestore(read.backup, await readBenchTables(photos.ids));
    const tables = photos.only ? plan.tables.map((t) => (t.name === "attachments" ? { ...t, label: "Photos" } : t)) : plan.tables;
    return {
      ok: true,
      createdAt: read.backup.createdAt,
      includesFiles: read.backup.includesFiles,
      total: plan.total,
      photoIds: photos.ids,
      photosOnly: photos.only,
      tables,
    };
  } catch (err) {
    console.error("previewRestore failed:", err);
    return { ok: false, error: "The backup could not be compared with the bench. Nothing was changed." };
  }
}

export type RestoreResult = { ok: true; written: number } | { ok: false; error: string };

/**
 * Puts back what the file has and the bench lacks or has changed. The plan is
 * worked out again here from the file and the database as they are now, so
 * what is written is never something the browser said.
 */
export async function applyRestore(formData: FormData): Promise<RestoreResult> {
  await requireSession();
  const confirm = String(formData.get("confirm") ?? "");
  if (confirm !== RESTORE_WORD) return { ok: false, error: `Type ${RESTORE_WORD} to confirm.` };
  const read = await readBackupFile(formData);
  if (!read.ok) return read;
  try {
    const plan = planRestore(read.backup, await readBenchTables(photosIn(read.backup).ids));
    const written = await writeRestore(plan.writes);
    revalidatePath("/", "layout");
    return { ok: true, written };
  } catch (err) {
    console.error("applyRestore failed:", err);
    return { ok: false, error: "The restore failed and nothing was changed." };
  }
}
