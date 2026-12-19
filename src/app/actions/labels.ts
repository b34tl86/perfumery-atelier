"use server";

import { eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import { brandAssets, labelTemplates } from "@/db/schema";
import { getSettings } from "@/db/queries";
import { assetUsage, checkBrandAsset } from "@/lib/brandAssets";
import { parseLayout, type Layout } from "@/lib/labelTemplate";

const refresh = () => {
  revalidatePath("/settings");
  revalidatePath("/labels");
};

/** Upload a font or image to the brand library. Fields: file, name. */
export async function uploadBrandAsset(formData: FormData): Promise<{ ok: boolean; error?: string; id?: string }> {
  await requireSession();
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Choose a file to upload." };
  const check = checkBrandAsset({ name: file.name, size: file.size });
  if (!check.ok) return check;
  const name = String(formData.get("name") ?? "").trim() || file.name.replace(/\.[^.]+$/, "");

  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    await getDb().insert(brandAssets).values({
      id,
      kind: check.kind,
      name,
      mime: check.mime,
      dataUrl: `data:${check.mime};base64,${bytes.toString("base64")}`,
      size: file.size,
    });
    refresh();
    return { ok: true, id };
  } catch (err) {
    console.error("uploadBrandAsset failed:", err);
    return { ok: false, error: "Upload failed. Please try again." };
  }
}

/** Delete an asset, unless a template or a print setting still uses it. */
export async function deleteBrandAsset(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireSession();
  try {
    const db = getDb();
    const [rows, settings] = await Promise.all([
      db.select({ name: labelTemplates.name, layout: labelTemplates.layout }).from(labelTemplates).where(isNull(labelTemplates.deletedAt)),
      getSettings(),
    ]);
    const templates = rows.flatMap((r) => {
      try {
        return [{ name: r.name, layout: parseLayout(r.layout) as Layout }];
      } catch {
        return []; // a template that cannot be read cannot be using the asset in any way we can see
      }
    });
    const used = assetUsage(id, templates, settings);
    if (used.length) return { ok: false, error: `Still used by: ${used.join(", ")}. Change those first.` };
    await db.delete(brandAssets).where(eq(brandAssets.id, id));
    refresh();
    return { ok: true };
  } catch (err) {
    console.error("deleteBrandAsset failed:", err);
    return { ok: false, error: "Delete failed. Please try again." };
  }
}
