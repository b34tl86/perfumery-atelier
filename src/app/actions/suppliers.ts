"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { readSitemapIndex } from "@/lib/shopSearch";
import { fetchSupplierHtml } from "@/lib/supplierSource";
import { BUILT_IN, hostOf, parseSuppliers, siteOf, supplierProblem, type Supplier } from "@/lib/suppliers";

export interface SupplierResult {
  ok: boolean;
  message: string;
}

async function saved(): Promise<Supplier[]> {
  const [row] = await getDb().select({ list: settings.supplierShops }).from(settings).where(eq(settings.id, "settings"));
  return parseSuppliers(row?.list);
}

async function save(list: Supplier[]) {
  const supplierShops = JSON.stringify(list);
  await getDb().insert(settings).values({ id: "settings", supplierShops }).onConflictDoUpdate({ target: settings.id, set: { supplierShops } });
  revalidatePath("/", "layout");
}

/** Whether a site is a Shopify shop, whose product list, prices and photos can be read, and where it really lives. Null when nothing answered. */
async function checkShop(site: string): Promise<{ site: string; reads: boolean } | null> {
  try {
    const { html, url } = await fetchSupplierHtml(`${site}/sitemap.xml`, 0, false, true, [hostOf(site)]);
    const home = new URL(url).origin;
    return readSitemapIndex(html, home).length > 0 ? { site: home, reads: true } : { site, reads: false };
  } catch (err) {
    // An answer of any kind means the site is there, only not one that can be read.
    const answered = err instanceof Error && /^(?:Supplier page returned HTTP|The selected source|The supplier page)/.test(err.message);
    return answered ? { site, reads: false } : null;
  }
}

export async function addSupplier(typedName: string, typedSite: string): Promise<SupplierResult> {
  await requireAccess("settings", "edit");
  const name = String(typedName).replace(/\s+/g, " ").trim();
  const site = String(typedSite).trim() ? siteOf(String(typedSite)) : "";
  try {
    const problem = supplierProblem(name, site, [...BUILT_IN, ...(await saved())]);
    if (problem) return { ok: false, message: problem };
    // Some sites answer only with "www." in front.
    const shop = site ? ((await checkShop(site)) ?? (await checkShop(`https://www.${hostOf(site)}`))) : { site: "", reads: false };
    if (!shop) return { ok: false, message: `${hostOf(site!)} did not answer. Check the address, or leave the website empty.` };
    // Read again: the check takes a while, and the list may have changed meanwhile.
    const now = await saved();
    const late = supplierProblem(name, shop.site, [...BUILT_IN, ...now]);
    if (late) return { ok: false, message: late };
    await save([...now, { name, ...shop }]);
    return {
      ok: true,
      message: shop.reads
        ? `${name} added. Get price, Find at shops and photos work for it.`
        : site
          ? `${name} added. Its site does not share prices in a form the app can read, so type them in.`
          : `${name} added. It is offered when you type a supplier's name.`,
    };
  } catch (err) {
    console.error("addSupplier failed:", err);
    return { ok: false, message: "The supplier could not be saved. Try again." };
  }
}

/** Takes a supplier off the list. Materials keep their rows, links and prices. */
export async function removeSupplier(name: string): Promise<SupplierResult> {
  await requireAccess("settings", "full");
  try {
    await save((await saved()).filter((s) => s.name !== name));
    return { ok: true, message: `${name} removed. Your materials keep its prices.` };
  } catch (err) {
    console.error("removeSupplier failed:", err);
    return { ok: false, message: "The supplier could not be removed. Try again." };
  }
}
