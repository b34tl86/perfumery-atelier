"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { applyRestore, createBackup, createPhotoBackup, listPhotoFiles, previewRestore, type RestorePreview } from "@/app/actions/backup";
import { Button, Panel, TableWrap } from "./ui";

type Preview = Extract<RestorePreview, { ok: true }>;

/** Hands a file the server made to the browser's own download. */
function saveFile(fileName: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/gzip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function BackupPanel() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<null | "backup" | "photos" | "check" | "restore">(null);
  const [backupNote, setBackupNote] = useState<{ tone: "ok" | "error"; text: string; offerSmaller?: boolean } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [restoreNote, setRestoreNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [typed, setTyped] = useState("");

  /** Downloads a backup of the bench as it is now. Returns whether a file was saved. */
  async function download(includeFiles: boolean): Promise<boolean> {
    const result = await createBackup(includeFiles);
    if (!result.ok) {
      setBackupNote({ tone: "error", text: result.error, offerSmaller: result.tooLarge && includeFiles });
      return false;
    }
    saveFile(result.fileName, result.base64);
    setBackupNote({
      tone: "ok",
      text: `Saved ${result.fileName}${result.includesFiles ? "" : ", without pictures and document contents"}.`,
    });
    return true;
  }

  /** Downloads material photos in numbered files. Returns how many files were saved, or null if any could not be. */
  async function downloadPhotos(ids?: string[]): Promise<number | null> {
    const files = await listPhotoFiles(ids);
    for (const [k, file] of files.entries()) {
      setBackupNote({ tone: "ok", text: `Preparing photo file ${k + 1} of ${files.length}…` });
      const result = await createPhotoBackup(file, k + 1, files.length);
      if (!result.ok) {
        setBackupNote({ tone: "error", text: `Photo file ${k + 1} of ${files.length} was not saved. ${result.error}` });
        return null;
      }
      saveFile(result.fileName, result.base64);
    }
    const count = files.flat().length;
    setBackupNote({
      tone: "ok",
      text:
        count === 0
          ? "There are no material photos to save."
          : `Saved ${count} ${count === 1 ? "photo" : "photos"} in ${files.length} ${files.length === 1 ? "file" : "files"}.${files.length > 1 ? " Check that all of them are in your downloads: the browser may ask before saving several." : ""}`,
    });
    return files.length;
  }

  async function onDownloadPhotos() {
    setBusy("photos");
    setBackupNote(null);
    try {
      await downloadPhotos();
    } catch {
      setBackupNote({ tone: "error", text: "The photos could not all be downloaded. Nothing was changed." });
    } finally {
      setBusy(null);
    }
  }

  async function onDownload(includeFiles: boolean) {
    setBusy("backup");
    setBackupNote(null);
    try {
      await download(includeFiles);
    } catch {
      setBackupNote({ tone: "error", text: "The backup could not be made. Nothing was changed." });
    } finally {
      setBusy(null);
    }
  }

  function reset() {
    setFile(null);
    setPreview(null);
    setTyped("");
    if (fileInput.current) fileInput.current.value = "";
  }

  async function onChoose(chosen: File | null) {
    reset();
    setRestoreNote(null);
    if (!chosen) return;
    setBusy("check");
    try {
      const form = new FormData();
      form.set("file", chosen);
      const result = await previewRestore(form);
      if (result.ok) {
        setFile(chosen);
        setPreview(result);
      } else {
        setRestoreNote({ tone: "error", text: result.error });
        if (fileInput.current) fileInput.current.value = "";
      }
    } catch {
      setRestoreNote({ tone: "error", text: "That file could not be read. Nothing was changed." });
    } finally {
      setBusy(null);
    }
  }

  async function onRestore() {
    if (!file || !preview) return;
    setBusy("restore");
    setRestoreNote(null);
    try {
      // The bench as it is now is saved first, so this restore can itself be undone. Photos have files of their own.
      const photoFiles = preview.photoIds.length > 0 ? await downloadPhotos(preview.photoIds) : 0;
      const saved = photoFiles !== null && (preview.photosOnly || (await download(true)) || (await download(false)));
      if (!saved) {
        setRestoreNote({ tone: "error", text: "The bench could not be backed up first, so nothing was restored." });
        return;
      }
      const form = new FormData();
      form.set("file", file);
      form.set("confirm", typed.trim());
      const result = await applyRestore(form);
      if (result.ok) {
        setRestoreNote({
          tone: "ok",
          text: `Restored ${result.written} ${result.written === 1 ? "item" : "items"}.${
            preview.photosOnly && photoFiles === 0 ? "" : ` A backup of ${preview.photosOnly ? "the photos as they were" : "the bench as it was"} has been saved to your downloads.`
          }`,
        });
        reset();
        router.refresh();
      } else {
        setRestoreNote({ tone: "error", text: result.error });
      }
    } catch {
      setRestoreNote({ tone: "error", text: "The restore did not finish. Check the bench before trying again." });
    } finally {
      setBusy(null);
    }
  }

  const touched = preview?.tables.filter((t) => t.add + t.change > 0) ?? [];
  const skipped = preview?.tables.filter((t) => t.skip > 0) ?? [];
  const noteClass = (tone: "ok" | "error") =>
    `rounded border p-2 text-[11px] ${tone === "ok" ? "border-jade-dim bg-jade-muted text-jade" : "border-danger/30 bg-danger/10 text-danger"}`;

  return (
    <Panel title="Backup & restore">
      <div className="space-y-3 border-b border-ink-800 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="mb-1 block text-[12px] font-semibold text-bright">Download a backup</span>
            <p className="max-w-md text-[11px] leading-relaxed text-mute">
              One file with every formula, accord, material, inspired oil, batch, evaluation, document and setting.
              Sign-in accounts and AI keys are not in it, and material photos have their own download below.
            </p>
          </div>
          <Button type="button" className="ml-auto" disabled={busy !== null} onClick={() => void onDownload(true)}>
            {busy === "backup" ? "Preparing…" : "Download backup"}
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="mb-1 block text-[12px] font-semibold text-bright">Download material photos</span>
            <p className="max-w-md text-[11px] leading-relaxed text-mute">
              Every material photo, in as many numbered files as it takes. Each file can be restored on its own, in any order.
            </p>
          </div>
          <Button type="button" className="ml-auto" disabled={busy !== null} onClick={() => void onDownloadPhotos()}>
            {busy === "photos" ? "Preparing…" : "Download photos"}
          </Button>
        </div>
        {backupNote && (
          <div role="status" className={noteClass(backupNote.tone)}>
            {backupNote.text}
            {backupNote.offerSmaller && (
              <button type="button" className="ml-2 underline" disabled={busy !== null} onClick={() => void onDownload(false)}>
                Download without pictures and documents
              </button>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="mb-1 block text-[12px] font-semibold text-bright">Restore from a backup</span>
            <p className="max-w-md text-[11px] leading-relaxed text-mute">
              Puts back what is missing and returns changed items to the backup&apos;s version. Nothing you added
              since the backup is removed. Choosing a file only shows what would happen.
            </p>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".gz,.json,application/gzip,application/json"
            aria-label="Backup file to restore"
            className="hidden"
            onChange={(e) => void onChoose(e.target.files?.[0] ?? null)}
          />
          <Button type="button" className="ml-auto" disabled={busy !== null} onClick={() => fileInput.current?.click()}>
            {busy === "check" ? "Reading…" : "Choose a backup file"}
          </Button>
        </div>

        {restoreNote && (
          <div role="status" className={noteClass(restoreNote.tone)}>
            {restoreNote.text}
          </div>
        )}

        {preview && file && (
          <div className="space-y-3 rounded border border-ink-700 bg-ink-950/40 p-3">
            <p className="text-[11px] text-dim">
              <span className="font-medium text-bright">{file.name}</span>, made {when(preview.createdAt)}
              {preview.includesFiles ? "" : ". It has no pictures, document contents, fonts or logos, so those are left as they are"}.
            </p>
            {skipped.length > 0 && (
              <p className="text-[11px] text-warn">
                Not put back, because their files are not in this backup:{" "}
                {skipped.map((t) => `${t.skip} ${t.label.toLowerCase()}`).join(", ")}. Restore from a backup with files to bring them back.
              </p>
            )}
            {preview.total === 0 ? (
              <p className="text-[11px] text-bright">Nothing to restore: the bench already has everything in this backup.</p>
            ) : (
              <>
                <TableWrap fit tableClassName="!text-[11px]">
                  <thead>
                    <tr className="text-left text-[11px] text-mute">
                      <th className="py-1 font-medium">What</th>
                      <th className="py-1 text-right font-medium">Put back (missing)</th>
                      <th className="py-1 text-right font-medium">Return to backup (changed)</th>
                      <th className="py-1 text-right font-medium">Already the same</th>
                    </tr>
                  </thead>
                  <tbody>
                    {touched.map((t) => (
                      <tr key={t.name} className="border-t border-ink-800">
                        <td className="py-1 text-bright">{t.label}</td>
                        <td className="num py-1 text-right">{t.add}</td>
                        <td className="num py-1 text-right">{t.change}</td>
                        <td className="num py-1 text-right text-mute">{t.same}</td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
                <p className="text-[11px] leading-relaxed text-mute">
                  Changed items lose the edits made since {when(preview.createdAt)}. Before anything is written, a backup
                  of {preview.photosOnly ? "the photos it would replace" : "the bench as it is now"} is downloaded, so this can be undone.
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label htmlFor="restore-confirm">Type RESTORE to confirm</label>
                    <input
                      id="restore-confirm"
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      autoComplete="off"
                      className="w-40"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="danger"
                    disabled={busy !== null || typed.trim() !== "RESTORE"}
                    onClick={() => void onRestore()}
                  >
                    {busy === "restore" ? "Restoring…" : `Restore ${preview.total} ${preview.total === 1 ? "item" : "items"}`}
                  </Button>
                  <Button type="button" disabled={busy !== null} onClick={reset}>
                    Cancel
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
