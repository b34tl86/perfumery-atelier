"use server";

import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ingredients } from "@/db/schema";
import { getSettings, loadListNames, loadSuppliers } from "@/db/queries";
import { getAICandidates, savedKeys } from "@/lib/aiWrapper";
import { askEach } from "@/lib/askAssistant";
import { requireAccess, requireAny } from "@/lib/auth";
import { fillsFor, IDENTITY_KEYS } from "@/lib/materialFill";
import { spellMaterial } from "@/lib/materialLists";
import { askAboutMaterial, Suggested, type Source, type SuggestedMaterial } from "@/lib/materialLookup";
import { findOnGoodScents, GOOD_SCENTS } from "@/lib/goodScents";
import { casByName, lookupOnline } from "@/lib/onlineLookup";
import { runLookup } from "@/lib/lookupOrder";
import { parseLookup } from "@/lib/lookupSettings";
import { readShopInfo, readShopPage } from "@/lib/shopInfo";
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
  /** The AI read the material's own link, which the app could not. */
  readLink?: boolean;
}

const LIST_KEPT_SECONDS = 7 * 24 * 60 * 60;

/** Finds the material's page on The Good Scents Company and reads its values; no AI involved. */
async function lookupGoodScents(material: { name: string; synonym: string; cas: string }): Promise<EnrichResult> {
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
async function readSupplierLinks(material: { name: string; synonym: string; cas: string; links: string[] }, skip: string[]): Promise<EnrichResult & { refused: string[] }> {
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
 * Looks a material up in the sources the owner chose in Settings, in their
 * order. AI is among them only when it was switched on there.
 */
async function readSources(material: { name: string; synonym: string; cas: string; link: string }): Promise<EnrichResult> {
  if (!material.name.trim()) return { ok: false, error: "Enter a material name first." };
  await loadSuppliers();
  const settings = await getSettings();
  return runLookup(parseLookup(settings.lookupOrder), { ...material, link: String(material.link) }, {
    shop: async (m) => {
      const at = infoPage(m.link);
      if (!at) return m.link.trim() ? { ok: false, error: "Your link was not read: without AI the app cannot read that shop’s pages." } : null;
      try {
        return await readDetails(at, m, (await loadListNames()).maker);
      } catch (err) {
        return { ok: false, error: shopFailure(at.shop, err, "").trim() };
      }
    },
    goodscents: lookupGoodScents,
    pubchem: (m) => lookupMaterialOnline(m.name),
    ai: async (m) => {
      const candidates = getAICandidates(settings.aiModel || "gemini-3.8-flash", savedKeys(settings), false);
      // A page from a shop the app cannot read itself. If it will not open, the AI searches instead.
      const page = m.link.trim() && !infoPage(m.link) ? await fetchSupplierPage(m.link.trim()).catch(() => undefined) : undefined;
      // The other sources have used part of the minute a request may take.
      const asked = await askEach(candidates, (c, signal) => askAboutMaterial(c, { subject: m.name.trim(), hint: m.synonym || undefined, page, signal }), { eachMs: 20_000, totalMs: 32_000 });
      return asked.ok ? { ok: true, ...asked.answer, model: asked.model, readLink: !!page } : { ok: false, error: asked.error };
    },
  });
}

/** Looks up the material being typed in the editor. */
export async function lookupMaterialInfo(material: { name: string; synonym: string; cas: string; link: string }): Promise<EnrichResult> {
  await requireAccess("materials", "edit");
  return readSources(material);
}

/** Looks a material up and says what could change. Saves nothing: the owner ticks what to keep. */
export async function suggestForIngredient(id: string, identityOnly = false, skipShops: string[] = []) {
  await requireAccess("materials", "edit");
  const [ing] = await getDb().select().from(ingredients).where(eq(ingredients.id, id));
  if (!ing) return { ok: false as const, name: "One material", error: "It is no longer in the library.", refused: [] as string[] };
  const mine = { name: ing.name, synonym: ing.synonym ?? "", cas: ing.cas ?? "" };
  const links = [...ing.suppliers].sort((a, b) => Number(!!b.preferred) - Number(!!a.preferred)).flatMap((s) => (s.url && infoPage(s.url) ? [s.url] : []));
  let res: Awaited<ReturnType<typeof readSources>> & { refused?: string[] };
  if (identityOnly) res = await readSupplierLinks({ ...mine, links }, skipShops);
  else {
    res = await readSources({ ...mine, link: links[0] ?? "" });
  }
  const refused = res.refused ?? [];
  if (!res.ok || !res.suggestion) return { ok: false as const, name: ing.name, error: res.error ?? "Lookup failed.", refused };
  const fills = fillsFor(ing, spellMaterial(res.suggestion as { maker: string | null; origin: string | null; type?: string; family?: string }, await loadListNames()) as typeof res.suggestion);
  return {
    ok: true as const,
    name: ing.name,
    source: res.model ?? "the lookup",
    confidence: res.suggestion.confidence,
    warning: res.suggestion.notesForUser,
    sources: res.sources ?? [],
    fromMemory: !!res.fromMemory,
    refused,
    fills: identityOnly ? fills.filter((f) => IDENTITY_KEYS.includes(f.key) && (f.empty || f.key !== "synonym")) : fills,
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
  await requireAny(["materials", "edit"], ["shopping", "edit"]);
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
  await requireAny(["materials", "edit"], ["shopping", "edit"]);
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
async function lookupMaterialOnline(name: string): Promise<EnrichResult> {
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
