"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { attachments, ingredients } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { MAX_PHOTO_BYTES, namesAgree, photoPage, photoPages, photoType, readPhoto, type ShopPhoto } from "@/lib/shopPhoto";
import { shopProduct } from "@/lib/shopPrice";
import { fetchSupplierHtml, fetchSupplierImage } from "@/lib/supplierSource";

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The first photo on a material's own shop links, best shop first. Reads only; nothing is saved. */
export async function findShopPhoto(links: string[], names: string): Promise<{ photo?: ShopPhoto; error?: string }> {
  await requireSession();
  const pages = photoPages(links.slice(0, 20).map(String));
  if (pages.length === 0) return { error: "Add a product link from Fraterworks, Aromology, Perfumer's Apprentice, PerfumersWorld or Bulkaroma first." };
  const missed: string[] = [];
  for (const { shop, page } of pages) {
    // Shops are asked at most once a second, and Perfumer's Apprentice asks for five seconds.
    const wait = shop === "Perfumer's Apprentice" ? 5000 : 1000;
    try {
      await pause(1000);
      const shopify = shopProduct(page) !== null;
      const { html } = await fetchSupplierHtml(shopify ? `${page}.js` : page, 0, shopify);
      const { title, image } = readPhoto(shop, page, html);
      if (!image) {
        missed.push(`${shop} has no photo of it.`);
        continue;
      }
      await pause(wait);
      const bytes = await fetchSupplierImage(image);
      const mime = photoType(bytes);
      if (!mime || bytes.length > MAX_PHOTO_BYTES) {
        missed.push(`${shop}'s photo cannot be used.`);
        continue;
      }
      return { photo: { dataUrl: `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`, shop, page, title: title.slice(0, 120), doubtful: !namesAgree(names, title) } };
    } catch (err) {
      const status = err instanceof Error ? err.message.match(/HTTP (\d+)/)?.[1] : undefined;
      missed.push(status === "404" ? `${shop} no longer has this page.` : `${shop} could not be read right now.`);
    }
  }
  return { error: missed.join(" ") };
}

/** One photo per material, kept with its documents so permanent deletion already covers it. Backups give photos their own files. */
const photoId = (materialId: string) => `photo-${materialId}`;

export interface SavedPhoto {
  shop: string;
  page: string;
  /** Changes when the photo does, so the browser may keep its copy. */
  version: number;
}

export async function getMaterialPhoto(materialId: string): Promise<SavedPhoto | null> {
  await requireSession();
  const [row] = await getDb()
    .select({ shop: attachments.label, page: attachments.storageKey, at: attachments.createdAt })
    .from(attachments)
    .where(and(eq(attachments.id, photoId(materialId)), isNotNull(attachments.dataUrl)));
  return row ? { shop: row.shop ?? "", page: row.page, version: row.at.getTime() } : null;
}

/** Saves, replaces or (with null) removes a material's photo. */
export async function saveMaterialPhoto(materialId: string, photo: { dataUrl: string; page: string } | null): Promise<SavedPhoto | null> {
  await requireSession();
  const db = getDb();
  const id = photoId(String(materialId));
  if (!photo) {
    await db.delete(attachments).where(eq(attachments.id, id));
      revalidatePath("/ingredients");
    revalidatePath("/shopping");
    return null;
  }
  const from = photoPage(String(photo.page));
  const bytes = Buffer.from(String(photo.dataUrl).split(",")[1] ?? "", "base64");
  const mime = photoType(bytes);
  if (!from || !mime || bytes.length > MAX_PHOTO_BYTES) throw new Error("That is not a photo from a supported shop.");
  const [owner] = await db.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.id, materialId));
  if (!owner) throw new Error("That material no longer exists.");
  const row = {
    parentType: "ingredient",
    parentId: materialId,
    fileName: `photo.${mime.split("/")[1]}`,
    fileType: mime,
    fileSize: bytes.length,
    storageKey: from.page,
    dataUrl: `data:${mime};base64,${bytes.toString("base64")}`,
    label: from.shop,
    createdAt: new Date(),
  };
  await db.insert(attachments).values({ id, ...row }).onConflictDoUpdate({ target: attachments.id, set: row });
  revalidatePath("/ingredients");
  revalidatePath("/shopping");
  return { ...from, version: row.createdAt.getTime() };
}
