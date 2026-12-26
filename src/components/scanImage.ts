import { extractFromDocument, type ExtractResult } from "@/app/actions/extract";
import { fileKind } from "@/lib/formulaImport";

/** Long enough for small handwriting to stay readable, and small enough to send. */
const MAX_EDGE = 2400;
const SEND_AS_IS = 1_500_000;
const MAX_SEND = 4 * 1024 * 1024;

/** A photo ready to be read: turned the right way up, shrunk, and a type every AI accepts. */
async function shrinkForScan(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    // Most browsers cannot open an iPhone's HEIC, but some AIs can.
    if (/\.hei[cf]$/i.test(file.name) && file.size <= MAX_SEND) return new File([file], file.name, { type: "image/heic" });
    throw new Error("This browser cannot open that photo. Save it as JPEG or PNG, or take a screenshot of it, and try again.");
  }
  try {
    const edge = Math.max(bitmap.width, bitmap.height);
    if (edge <= MAX_EDGE && file.size <= SEND_AS_IS && ["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
    const scale = Math.min(1, MAX_EDGE / edge);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot resize the photo. Try a smaller one.");
    // A see-through screenshot would otherwise turn black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.75, 0.6]) {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.size <= MAX_SEND) return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
    throw new Error("That photo is too detailed to send. Crop it to the formula and try again.");
  } finally {
    bitmap.close();
  }
}

export const cannotRead = (name: string) => `${name} cannot be read here. Use a photo, a PDF, or a text or CSV file. Save a Word or Excel file as PDF or CSV first.`;

/** Sends a photo or PDF to be read. Never throws: a failure comes back as text for the owner. */
export async function scanFile(file: File): Promise<ExtractResult> {
  let ready: File;
  try {
    if (fileKind(file.name, file.type) === "pdf") {
      if (file.size > MAX_SEND) return { ok: false, error: `${file.name} is ${(file.size / 1e6).toFixed(1)} MB. A PDF must be under 4 MB. Take a photo or screenshot of the page instead.` };
      ready = new File([file], file.name, { type: "application/pdf" });
    } else ready = await shrinkForScan(file);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "That photo could not be opened." };
  }
  const fd = new FormData();
  fd.append("file", ready);
  try {
    return await extractFromDocument(fd);
  } catch {
    return { ok: false, error: "The file did not reach the app. Check your connection and try again." };
  }
}
