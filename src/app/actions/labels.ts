"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { permissionsOf, requireAccess, requireAny } from "@/lib/auth";
import { getDb } from "@/db";
import { brandAssets, labelTemplates } from "@/db/schema";
import { getSettings } from "@/db/queries";
import { assetUsage, checkBrandAsset } from "@/lib/brandAssets";
import { allows } from "@/lib/permissions";
import { parseLayout, parsePaper, type Layout } from "@/lib/labelTemplate";

const refresh = () => {
  revalidatePath("/settings");
  revalidatePath("/labels");
};

/** Upload a font or image to the brand library. Fields: file, name. */
export async function uploadBrandAsset(formData: FormData): Promise<{ ok: boolean; error?: string; id?: string }> {
  await requireAny(["labels", "edit"], ["settings", "edit"]);
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Choose a file to upload." };
  const check = checkBrandAsset({ name: file.name, size: file.size });
  if (!check.ok) return check;
  const name = (String(formData.get("name") ?? "").trim() || file.name.replace(/\.[^.]+$/, "")).slice(0, 80);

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
  const user = await requireAny(["labels", "full"], ["settings", "full"]);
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
    if (used.length && !allows(permissionsOf(user), "labels", "view")) return { ok: false, error: "Still used by a label template or a print setting. It cannot be deleted yet." };
    if (used.length) return { ok: false, error: `Still used by: ${used.join(", ")}. Change those first.` };
    await db.delete(brandAssets).where(eq(brandAssets.id, id));
    refresh();
    return { ok: true };
  } catch (err) {
    console.error("deleteBrandAsset failed:", err);
    return { ok: false, error: "Delete failed. Please try again." };
  }
}

type Result = { ok: boolean; id?: string; error?: string };
const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);
const live = (id: string) => and(eq(labelTemplates.id, id), isNull(labelTemplates.deletedAt));
const GONE = "That template no longer exists. Reload the page.";

function cleanName(name: unknown): string | null {
  const n = typeof name === "string" ? name.trim() : "";
  return n.length >= 1 && n.length <= 80 ? n : null;
}

/** Create (no id) or update a template. Paper and layout are checked here, whatever the browser sent. */
export async function saveLabelTemplate(input: { id?: string; name: string; paper: unknown; layout: unknown }): Promise<Result> {
  await requireAccess("labels", "edit");
  const name = cleanName(input.name);
  if (!name) return { ok: false, error: "A template name is 1 to 80 characters." };
  let paper, layout;
  try {
    paper = parsePaper(input.paper);
    layout = parseLayout(input.layout);
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
  try {
    const db = getDb();
    let id = input.id;
    if (id) {
      const rows = await db.update(labelTemplates).set({ name, paper, layout, updatedAt: new Date() }).where(live(id)).returning({ id: labelTemplates.id });
      if (!rows.length) return { ok: false, error: GONE };
    } else {
      id = newId();
      await db.insert(labelTemplates).values({ id, name, paper, layout });
    }
    revalidatePath("/labels");
    return { ok: true, id };
  } catch (err) {
    console.error("saveLabelTemplate failed:", err);
    return { ok: false, error: "Save failed. Please try again." };
  }
}

/** A copy of the saved template, named "<name> copy". */
export async function duplicateLabelTemplate(id: string): Promise<Result> {
  await requireAccess("labels", "edit");
  try {
    const db = getDb();
    const [row] = await db.select().from(labelTemplates).where(live(id));
    if (!row) return { ok: false, error: GONE };
    const copy = newId();
    await db.insert(labelTemplates).values({ id: copy, name: `${row.name.slice(0, 75)} copy`, paper: row.paper, layout: row.layout });
    revalidatePath("/labels");
    return { ok: true, id: copy };
  } catch (err) {
    console.error("duplicateLabelTemplate failed:", err);
    return { ok: false, error: "Duplicate failed. Please try again." };
  }
}

export async function renameLabelTemplate(id: string, name: string): Promise<Result> {
  await requireAccess("labels", "edit");
  const clean = cleanName(name);
  if (!clean) return { ok: false, error: "A template name is 1 to 80 characters." };
  try {
    const rows = await getDb().update(labelTemplates).set({ name: clean, updatedAt: new Date() }).where(live(id)).returning({ id: labelTemplates.id });
    if (!rows.length) return { ok: false, error: GONE };
    revalidatePath("/labels");
    return { ok: true, id };
  } catch (err) {
    console.error("renameLabelTemplate failed:", err);
    return { ok: false, error: "Rename failed. Please try again." };
  }
}

/** Soft delete: the row stays, so a template can still be recovered. */
export async function deleteLabelTemplate(id: string): Promise<Result> {
  await requireAccess("labels", "full");
  try {
    await getDb().update(labelTemplates).set({ deletedAt: new Date() }).where(live(id));
    revalidatePath("/labels");
    return { ok: true };
  } catch (err) {
    console.error("deleteLabelTemplate failed:", err);
    return { ok: false, error: "Delete failed. Please try again." };
  }
}
