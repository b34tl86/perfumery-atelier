"use server";

import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { loadSuppliers } from "@/db/queries";
import { attachments, ingredients, inspiredOils } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { MAX_PHOTO_BYTES, PHOTOS_AT_ONCE, namesAgree, photoPage, photoPages, photoType, readPhoto, readableShops, type ShopPhoto } from "@/lib/shopPhoto";
import { catalogue } from "@/lib/shopCatalogue";
import { bestByName, nameTerms, productKey, type ShopHit, type ShopProduct } from "@/lib/shopSearch";
import { shopProduct } from "@/lib/shopPrice";
import { fetchSupplierHtml, fetchSupplierImage } from "@/lib/supplierSource";

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The first photo on a material's own shop links, best shop first. Reads only; nothing is saved. */
export async function findShopPhoto(links: string[], names: string): Promise<{ photo?: ShopPhoto; error?: string }> {
  await requireAccess("materials", "edit");
  return readShopPhoto(links, names);
}

async function readShopPhoto(links: string[], names: string): Promise<{ photo?: ShopPhoto; error?: string }> {
  await loadSuppliers();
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
  await requireAccess("materials", "view");
  const [row] = await getDb()
    .select({ shop: attachments.label, page: attachments.storageKey, at: attachments.createdAt })
    .from(attachments)
    .where(and(eq(attachments.id, photoId(materialId)), eq(attachments.parentType, "ingredient"), isNotNull(attachments.dataUrl)));
  return row ? { shop: row.shop ?? "", page: row.page, version: row.at.getTime() } : null;
}

const TAKEN = "The photo could not be saved: another record already has a photo in its place.";

/**
 * Adds a photo or replaces the one there. Materials and oils share the way ids
 * are made, so a row of the other type is left as it is. False when it was.
 */
async function storePhoto(id: string, row: Omit<typeof attachments.$inferInsert, "id"> & { parentType: string }): Promise<boolean> {
  const stored = await getDb()
    .insert(attachments)
    .values({ id, ...row })
    .onConflictDoUpdate({ target: attachments.id, set: row, setWhere: eq(attachments.parentType, row.parentType) })
    .returning({ id: attachments.id });
  return stored.length > 0;
}

/** The row for a photo, refused unless it is a real picture from a supported shop. */
function photoRow(materialId: string, photo: { dataUrl: string; page: string }) {
  const from = photoPage(String(photo.page));
  const bytes = Buffer.from(String(photo.dataUrl).split(",")[1] ?? "", "base64");
  const mime = photoType(bytes);
  if (!from || !mime || bytes.length > MAX_PHOTO_BYTES) throw new Error("That is not a photo from a supported shop.");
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
  return { from, row };
}

/** Saves, replaces or (with null) removes a material's photo. */
export async function saveMaterialPhoto(materialId: string, photo: { dataUrl: string; page: string } | null): Promise<SavedPhoto | null> {
  await requireAccess("materials", "edit");
  const db = getDb();
  const id = photoId(String(materialId));
  if (!photo) {
    await db.delete(attachments).where(and(eq(attachments.id, id), eq(attachments.parentType, "ingredient")));
      revalidatePath("/ingredients");
    revalidatePath("/shopping");
    return null;
  }
  const { from, row } = photoRow(materialId, photo);
  const [owner] = await db.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.id, materialId));
  if (!owner) throw new Error("That material no longer exists.");
  if (!(await storePhoto(id, row))) throw new Error(TAKEN);
  revalidatePath("/ingredients");
  revalidatePath("/shopping");
  return { ...from, version: row.createdAt.getTime() };
}

/** Saves, replaces or (with null) removes the photo the owner added to an inspired oil. */
export async function saveOilPhoto(oilId: string, dataUrl: string | null): Promise<{ ok: true; version: number | null } | { ok: false; error: string }> {
  await requireAccess("oils", "edit");
  const db = getDb();
  const id = photoId(String(oilId));
  if (!dataUrl) {
    await db.delete(attachments).where(and(eq(attachments.id, id), eq(attachments.parentType, "inspiredOil")));
    revalidatePath("/inspired-oils");
    return { ok: true, version: null };
  }
  const bytes = Buffer.from(String(dataUrl).split(",")[1] ?? "", "base64");
  const mime = photoType(bytes);
  if (!mime || bytes.length > MAX_PHOTO_BYTES) return { ok: false, error: "That file is not a photo the app can keep." };
  const [owner] = await db.select({ id: inspiredOils.id }).from(inspiredOils).where(eq(inspiredOils.id, String(oilId)));
  if (!owner) return { ok: false, error: "That oil no longer exists." };
  const row = {
    parentType: "inspiredOil",
    parentId: owner.id,
    fileName: `photo.${mime.split("/")[1]}`,
    fileType: mime,
    fileSize: bytes.length,
    storageKey: "oil-photo",
    dataUrl: `data:${mime};base64,${bytes.toString("base64")}`,
    label: "Photo",
    createdAt: new Date(),
  };
  if (!(await storePhoto(id, row))) return { ok: false, error: TAKEN };
  revalidatePath("/inspired-oils");
  return { ok: true, version: row.createdAt.getTime() };
}

export interface FoundPhoto {
  id: string;
  photo?: ShopPhoto;
}

/**
 * Photos for a few materials at once: from their own shop links first, then by
 * name in the shops' product lists. Anything but an exact name is marked
 * doubtful. Reads only; nothing is saved.
 */
export async function findPhotosFor(ids: string[]): Promise<{ found: FoundPhoto[]; unread: string[] }> {
  await requireAccess("materials", "edit");
  await loadSuppliers();
  const wanted = ids.slice(0, PHOTOS_AT_ONCE).map(String);
  const rows = await getDb()
    .select({ id: ingredients.id, name: ingredients.name, synonym: ingredients.synonym, suppliers: ingredients.suppliers })
    .from(ingredients)
    .where(inArray(ingredients.id, wanted));
  const unread: string[] = [];
  const shops: { shop: string; products: ShopProduct[] }[] = await Promise.all(
    // Perfumer's Apprentice has no list to look in, only its own search at one question every five seconds.
    readableShops().filter((shop) => shop !== "Perfumer's Apprentice").map(async (shop) => {
      const products = await catalogue(shop).catch((err) => {
        console.error(`findPhotosFor: ${shop} failed:`, err);
        unread.push(shop);
        return [];
      });
      return { shop, products };
    }),
  );

  // Shopify's picture store is made for many requests at once; a shop's own site is asked once a second.
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T,>(ask: () => Promise<T>): Promise<T> => {
    const mine = turn.then(ask);
    turn = mine.catch(() => {}).then(() => pause(1000));
    return mine;
  };
  const read = async (hit: ShopHit, doubtful: boolean): Promise<ShopPhoto | undefined> => {
    try {
      const get = () => fetchSupplierImage(hit.image!);
      const bytes = await (hit.image!.startsWith("https://cdn.shopify.com/") ? get() : inTurn(get));
      const mime = photoType(bytes);
      if (!mime || bytes.length > MAX_PHOTO_BYTES) return undefined;
      return { dataUrl: `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`, shop: hit.shop, page: hit.page, title: hit.title.slice(0, 120), doubtful };
    } catch {
      return undefined;
    }
  };

  const found = await Promise.all(
    rows.map(async ({ id, name, synonym, suppliers }): Promise<FoundPhoto> => {
      const names = `${name} ${synonym ?? ""}`;
      const links = photoPages((suppliers ?? []).map((o) => o.url ?? ""));
      let unlisted = false;
      for (const link of links) {
        const listed = shops.find((s) => s.shop === link.shop)?.products.find((p) => productKey(p.page) === productKey(link.page));
        if (!listed) unlisted = true;
        const photo = listed?.image && (await read({ ...listed, shop: link.shop, page: link.page }, !namesAgree(names, listed.title)));
        if (photo) return { id, photo };
      }
      // A linked product that is in no list may still have its page.
      if (unlisted) {
        const { photo } = await inTurn(() => readShopPhoto(links.slice(0, 2).map((l) => l.page), names)).catch(() => ({ photo: undefined }));
        if (photo) return { id, photo };
      }
      const best = bestByName(nameTerms(name, synonym ?? ""), shops);
      return { id, photo: best ? await read(best.hit, !best.exact) : undefined };
    }),
  );
  return { found, unread };
}

/** Saves the photos chosen in the bulk window, a few at a time. A material that already has one keeps it. Returns how many were saved. */
export async function saveFoundPhotos(photos: { id: string; dataUrl: string; page: string }[]): Promise<number> {
  await requireAccess("materials", "edit");
  const db = getDb();
  const few = photos.slice(0, PHOTOS_AT_ONCE);
  const owners = await db.select({ id: ingredients.id }).from(ingredients).where(inArray(ingredients.id, few.map((p) => String(p.id))));
  const rows = few.filter((p) => owners.some((o) => o.id === p.id)).map((p) => ({ id: photoId(p.id), ...photoRow(p.id, p).row }));
  if (rows.length === 0) return 0;
  const saved = await db.insert(attachments).values(rows).onConflictDoNothing().returning({ id: attachments.id });
  return saved.length;
}
