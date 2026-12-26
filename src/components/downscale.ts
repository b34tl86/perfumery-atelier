/** Long side, in pixels, that a reference image is reduced to before storing. */
const MAX_EDGE = 1100;
/** Refuse anything that would still be heavy in a row of the database. */
const MAX_STORED_BYTES = 600_000;

/**
 * Shrinks a chosen picture to something a database row can carry.
 *
 * A phone photograph is several megabytes and none of that detail survives
 * being looked at in a 300px panel, so it is drawn to a canvas at a sane size
 * and re-encoded as JPEG. What comes back is a data URL, which is why the
 * size is checked rather than assumed.
 */
export async function downscale(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This browser cannot open that picture. Use a JPEG or PNG.");
  });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize the image.");
  // A see-through picture would otherwise turn black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.7, 0.55]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= MAX_STORED_BYTES) return url;
  }
  throw new Error("That image is too detailed to store. Try a smaller crop.");
}

/** The picture in a paste, if there is one. Pasted text is left alone. */
export const pastedImage = (e: React.ClipboardEvent) => [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
