"use server";

import { gunzipSync, gzipSync } from "node:zlib";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { buildBackup, parseBackup, planRestore, type Backup } from "@/lib/backup";
import { readBenchTables, writeRestore } from "@/lib/backupStore";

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

/** The whole bench as one compressed file. Reads only. */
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
    const stamp = now.toISOString().slice(0, 16).replace("T", "-").replace(":", "");
    return { ok: true, fileName: `atelier-backup-${stamp}${includeFiles ? "" : "-no-files"}.json.gz`, base64, includesFiles: includeFiles };
  } catch (err) {
    console.error("createBackup failed:", err);
    return { ok: false, tooLarge: false, error: "The backup could not be made. Nothing was changed." };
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
      tables: { name: string; label: string; add: number; change: number; same: number; skip: number }[];
    }
  | { ok: false; error: string };

/** What restoring this file would do. Reads only; nothing is written. */
export async function previewRestore(formData: FormData): Promise<RestorePreview> {
  await requireSession();
  const read = await readBackupFile(formData);
  if (!read.ok) return read;
  try {
    const plan = planRestore(read.backup, await readBenchTables());
    return { ok: true, createdAt: read.backup.createdAt, includesFiles: read.backup.includesFiles, total: plan.total, tables: plan.tables };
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
    const plan = planRestore(read.backup, await readBenchTables());
    const written = await writeRestore(plan.writes);
    revalidatePath("/", "layout");
    return { ok: true, written };
  } catch (err) {
    console.error("applyRestore failed:", err);
    return { ok: false, error: "The restore failed and nothing was changed." };
  }
}
