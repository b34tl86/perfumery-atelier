/**
 * What may be attached to a formula or a material, checked on the server for
 * every upload and offered to the file chooser so the two agree.
 *
 * A file is judged by its extension, not by the type the browser reports: the
 * type is whatever the sender says it is. Formats a browser would run or
 * render as a page (HTML, SVG, scripts) are left out on purpose.
 */

/** Stays under the 4.5 MB a hosted request may carry, with room for the form around the file. */
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

const TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

const EXTENSIONS = Object.keys(TYPES);

const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name.trim())?.[1]?.toLowerCase() ?? "";

/** The type recorded for a file, taken from its name. */
export function attachmentMime(name: string): string {
  return (TYPES as Record<string, string>)[extensionOf(name)] ?? "application/octet-stream";
}

export const ATTACHMENT_ACCEPT = EXTENSIONS.map((e) => `.${e}`).join(",");

const PARENTS = ["formula", "accord", "ingredient"];

export type AttachmentCheck = { ok: true } | { ok: false; error: string };

export function checkAttachment(file: { name: string; size: number; parentType: string; parentId: string }): AttachmentCheck {
  if (!PARENTS.includes(file.parentType) || !file.parentId) {
    return { ok: false, error: "This file is not attached to a formula, an accord or a material." };
  }
  if (!EXTENSIONS.includes(extensionOf(file.name))) {
    return { ok: false, error: "That file type cannot be attached. Use a PDF, an image, a text or CSV file, or a Word or Excel document." };
  }
  if (file.size <= 0) return { ok: false, error: "That file is empty." };
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: "That file is too large. The limit is 4 MB." };
  return { ok: true };
}

/** The name kept with the file: no folders, no control characters, a sane length. */
export function safeFileName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+\./g, ".")
    .trim();
  if (base.length <= 120) return base || "file";
  const dot = base.lastIndexOf(".");
  const extension = dot > 0 ? base.slice(dot) : "";
  return base.slice(0, 120 - extension.length) + extension;
}
