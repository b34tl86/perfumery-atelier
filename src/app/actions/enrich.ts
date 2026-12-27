"use server";

import { getSettings, loadListNames, loadSuppliers } from "@/db/queries";
import { AI_MODELS } from "@/lib/aiModels";
import { getAICandidates, savedKeys } from "@/lib/aiWrapper";
import { ASK_LIMITS, askEach } from "@/lib/askAssistant";
import { requireSession } from "@/lib/auth";
import { askAboutMaterial, Suggested, type Source, type SuggestedMaterial } from "@/lib/materialLookup";
import { findOnGoodScents, GOOD_SCENTS } from "@/lib/goodScents";
import { casByName, isValidCas, lookupOnline } from "@/lib/onlineLookup";
import { mergeSuggestions, readShopInfo, readShopPage } from "@/lib/shopInfo";
import { searchShop } from "@/lib/shopCatalogue";
import { searchTerms, type ShopProduct } from "@/lib/shopSearch";
import { photoPage, readableShops } from "@/lib/shopPhoto";
import { infoPage, pageCurrency, readPacks, readPagePacks, shopProduct, type ShopPack } from "@/lib/shopPrice";
import { fetchSupplierHtml, fetchSupplierPage } from "@/lib/supplierSource";

export interface EnrichResult {
  ok: boolean;
  suggestion?: SuggestedMaterial;
  model?: string;
  error?: string;
  sources?: Source[];
  fromMemory?: boolean;
}

/**
 * Looks a material up with AI. Left on automatic it tries each configured
 * provider in turn, then the keyless PubChem + Wikipedia lookup. With a model
 * picked, only that provider answers, so its failure is said rather than hidden.
 */
export async function enrichMaterial(name: string, hint?: string, sourceUrl?: string, picked?: string): Promise<EnrichResult> {
  await requireSession();
  const subject = name.trim();
  if (!subject) return { ok: false, error: "Enter a material name first." };
  const only = AI_MODELS.some((m) => m.id === picked);

  let page: Awaited<ReturnType<typeof fetchSupplierPage>> | undefined;
  if (sourceUrl?.trim()) {
    try {
      await loadSuppliers();
      page = await fetchSupplierPage(sourceUrl.trim());
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  const settings = await getSettings();
  const candidates = getAICandidates(only ? picked! : settings.aiModel || "gemini-3.8-flash", savedKeys(settings), only);
  const fallsBack = !only && !page;
  const asked = await askEach(
    candidates,
    (c, signal) => askAboutMaterial(c, { subject, hint, page, signal }),
    // PubChem needs some of the minute too.
    fallsBack ? { eachMs: 26_000, totalMs: 44_000 } : ASK_LIMITS,
  );
  if (asked.ok) return { ok: true, ...asked.answer, model: asked.model };
  if (!fallsBack) return { ok: false, error: asked.error };

  const online = await lookupMaterialOnline(subject);
  return online.ok ? online : { ok: false, error: `${asked.error} ${online.error ?? ""}`.trim() };
}

const LIST_KEPT_SECONDS = 7 * 24 * 60 * 60;

/** Finds the material's page on The Good Scents Company and reads its values; no AI involved. */
export async function lookupGoodScents(material: { name: string; synonym: string; cas: string }): Promise<EnrichResult> {
  await requireSession();
  if (!material.name.trim()) return { ok: false, error: "Enter a material name first." };
  try {
    const found = await findOnGoodScents(
      material,
      async (path) => (await fetchSupplierHtml(GOOD_SCENTS + path, path.startsWith("/allproc-") ? LIST_KEPT_SECONDS : 0)).html,
      casByName,
    );
    if (!found) return { ok: false, error: `The Good Scents Company has no page we could match to “${material.name.trim()}”.` };
    return {
      ok: true,
      suggestion: found.suggestion,
      model: "The Good Scents Company",
      sources: [{ title: `The Good Scents Company: ${found.title}`, url: GOOD_SCENTS + found.path }],
    };
  } catch (err) {
    return { ok: false, error: `The Good Scents Company could not be read: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** A shop's product page and its product data. */
async function readShop({ shop, page }: { shop: string; page: string }) {
  // A shop may send the app to another region's page, with other prices, so the data is read from wherever it landed.
  const landed = await fetchSupplierHtml(page);
  // Shops are asked at most once a second.
  await new Promise((done) => setTimeout(done, 1000));
  const data = await fetchSupplierHtml(`${shopProduct(landed.url)?.page ?? page}.js`, 0, true);
  return { shop, url: landed.url, html: landed.html, product: JSON.parse(data.html) as unknown };
}

function shopFailure(shop: string, err: unknown, instead: string): string {
  const status = err instanceof Error ? err.message.match(/HTTP (\d+)/)?.[1] : undefined;
  if (status === "404") return `${shop} no longer has this page. Check the link.`;
  if (status === "403" || status === "429") return `${shop} is not letting the app read its page right now. ${instead}`;
  return `${shop}'s page could not be read. ${instead}`;
}

/** What one shop page says about a material. */
async function readDetails(at: NonNullable<ReturnType<typeof infoPage>>, material: { name: string; synonym: string; cas: string }, makers: string[]): Promise<EnrichResult> {
  if (at.plain) {
    const { html, url } = await fetchSupplierHtml(at.page);
    return { ok: true, suggestion: readShopPage(at.shop, html, material, makers), model: at.shop, sources: [{ title: `${at.shop}: ${material.name}`, url }] };
  }
  const read = await readShop(at);
  return {
    ok: true,
    suggestion: readShopInfo(read.shop, read.html, read.product, material, makers),
    model: read.shop,
    sources: [{ title: `${read.shop}: ${String((read.product as { title?: unknown }).title ?? material.name)}`, url: read.url }],
  };
}

/**
 * What a material's own supplier links say about it: no AI, and no other site.
 * The first page that is surely this material is used. `skip` names shops that
 * have refused, which are not asked again.
 */
export async function readSupplierLinks(material: { name: string; synonym: string; cas: string; links: string[] }, skip: string[]): Promise<EnrichResult & { refused: string[] }> {
  await requireSession();
  const refused: string[] = [];
  let doubtful: EnrichResult | null = null;
  let error = "";
  const makers = (await loadListNames()).maker;
  for (const link of material.links) {
    const at = infoPage(link);
    if (!at) continue;
    if (skip.includes(at.shop) || refused.includes(at.shop)) {
      error ||= `${at.shop} is not letting the app read its pages right now. Try again later.`;
      continue;
    }
    try {
      await shopTurn(at.shop);
      const read = await readDetails(at, material, makers);
      if (read.suggestion?.confidence !== "low") return { ...read, refused };
      doubtful ??= read;
    } catch (err) {
      if (err instanceof Error && /HTTP (?:403|429)/.test(err.message)) refused.push(at.shop);
      error ||= shopFailure(at.shop, err, "Try again later.");
    }
  }
  return doubtful ? { ...doubtful, refused } : { ok: false, error: error || "It has no link to a shop the app can read.", refused };
}

/**
 * Everything that can be read about a material without AI: its shop page, when
 * the link is for one we know, and The Good Scents Company for what the shop
 * leaves out. The shop's CAS number also helps to find the right page there.
 */
export async function lookupMaterialInfo(material: { name: string; synonym: string; cas: string; link: string }): Promise<EnrichResult> {
  await requireSession();
  if (!material.name.trim()) return { ok: false, error: "Enter a material name first." };
  await loadSuppliers();
  const product = infoPage(String(material.link));
  if (!product) return lookupGoodScents(material);

  let shop: EnrichResult;
  try {
    shop = await readDetails(product, material, (await loadListNames()).maker);
  } catch (err) {
    const missed = shopFailure(product.shop, err, "");
    const other = await lookupGoodScents(material);
    if (other.suggestion) other.suggestion.notesForUser = [missed.trim(), other.suggestion.notesForUser].filter(Boolean).join(" ");
    return other.ok ? other : { ok: false, error: `${missed.trim()} ${other.error ?? ""}`.trim() };
  }
  // A page that may be another material must not lead to a second wrong one.
  if (!shop.suggestion || shop.suggestion.confidence === "low") return shop;
  const cas = isValidCas(material.cas.trim()) ? material.cas : (shop.suggestion.cas ?? "");
  const scents = await lookupGoodScents({ ...material, cas });
  if (!scents.suggestion || scents.suggestion.confidence === "low") return shop;
  return {
    ok: true,
    suggestion: mergeSuggestions(shop.suggestion, scents.suggestion),
    model: `${shop.model} and The Good Scents Company`,
    sources: [...shop.sources!, ...scents.sources!],
  };
}

export interface ShopPriceResult {
  shop?: string;
  packs: ShopPack[];
  /** Blank when the page was not clear, for the owner to choose. */
  currency: string;
  error?: string;
}

// ponytail: kept per server copy, so two copies could ask closer together; one owner pressing one button does not need more.
const nextTurn = new Map<string, number>();

/** Waits until a shop may be asked again: one second apart, or the five Perfumer's Apprentice asks for. */
async function shopTurn(shop: string) {
  const at = Math.max(Date.now(), nextTurn.get(shop) ?? 0);
  nextTurn.set(shop, at + (shop === "Perfumer's Apprentice" ? 5000 : 1000));
  await new Promise((done) => setTimeout(done, at - Date.now()));
}

/** The packs and prices on a supplier's product page. Reads only; nothing is saved. */
export async function getShopPrice(link: string): Promise<ShopPriceResult> {
  await requireSession();
  await loadSuppliers();
  const product = photoPage(String(link));
  const failed = (error: string): ShopPriceResult => ({ packs: [], currency: "", error });
  if (!product) return failed("Paste a product link from Bulkaroma, Aromology, Fraterworks, PerfumersWorld Perfumer's Apprentice or a shop added in Settings.");
  const { shop } = product;
  const unsized = `${shop}'s page does not give a price for a pack in grams. Type the price instead.`;
  try {
    if (!shopProduct(product.page)) {
      await shopTurn(shop);
      const { html } = await fetchSupplierHtml(product.page);
      const found = readPagePacks(shop, product.page, html);
      return found.packs.length > 0 ? { shop, ...found } : failed(unsized);
    }
    const read = await readShop(product);
    const packs = readPacks(read.product);
    if (packs.length === 0) return failed(unsized);
    return { shop, packs, currency: pageCurrency(read.html, packs) };
  } catch (err) {
    return failed(shopFailure(shop, err, "Open the page and type the price."));
  }
}

export interface ShopSearchResult {
  shop: string;
  products: ShopProduct[];
  error?: string;
}

/** What the chosen shops sell under a material's names. One shop failing does not hold up the rest. Reads only; nothing is saved. */
export async function findAtShops(query: string, shops: string[]): Promise<ShopSearchResult[]> {
  await requireSession();
  await loadSuppliers();
  const terms = searchTerms(String(query).slice(0, 400));
  if (terms.length === 0) return [];
  return Promise.all(
    readableShops().filter((shop) => shops.includes(shop)).map(async (shop) => {
      try {
        return { shop, products: await searchShop(shop, terms) };
      } catch (err) {
        console.error(`findAtShops: ${shop} failed:`, err);
        return { shop, products: [], error: `${shop} could not be read right now. Open its search and paste the link.` };
      }
    }),
  );
}

/** Keyless lookup from PubChem and Wikipedia; no AI involved. */
export async function lookupMaterialOnline(name: string): Promise<EnrichResult> {
  await requireSession();
  const subject = name.trim();
  if (!subject) return { ok: false, error: "Enter a material name first." };
  try {
    const found = await lookupOnline(subject);
    if (!found) return { ok: false, error: `Nothing found online for “${subject}”.` };
    return { ok: true, suggestion: Suggested.parse(found), model: "PubChem + Wikipedia" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Online lookup failed: ${msg}` };
  }
}
