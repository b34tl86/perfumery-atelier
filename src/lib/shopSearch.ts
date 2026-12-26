import type { SupplierOffer } from "@/db/schema";
import { decodeEntities } from "./goodScents";
import { photoPage } from "./shopPhoto";
import { addedSuppliers } from "./suppliers";

/** One product as a shop's own list names it. */
export interface ShopProduct {
  title: string;
  page: string;
  /** Where its picture is, when the list says. */
  image?: string;
}
export interface ShopHit extends ShopProduct {
  shop: string;
}

/** The shops that publish a list of all their products, and where. */
const SITEMAP_SITES: Record<string, string> = {
  Fraterworks: "https://fraterworks.com",
  Aromology: "https://aromology.com",
  Bulkaroma: "https://bulkaroma.com",
};

export const listSite = (shop: string): string | undefined => SITEMAP_SITES[shop] ?? addedSuppliers().find((s) => s.reads && s.name === shop)?.site;

/** A shop's own search page, for a person to open. */
export function searchLink(shop: string, term: string): string {
  const q = encodeURIComponent(term);
  if (shop === "Perfumer's Apprentice") return `https://shop.perfumersapprentice.com/isearch3?searchterm=${q}`;
  if (shop === "PerfumersWorld") return `https://www.perfumersworld.com/product-search.php?query=${q}`;
  return `${listSite(shop)}/search?q=${q}`;
}

const text = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 160);

/** The product lists named in a site's index, leaving out the copies for other regions. */
export function readSitemapIndex(xml: string, site: string): string[] {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => decodeEntities(m[1].trim()))
    .filter((url) => url.startsWith(`${site}/sitemap_products_`))
    .slice(0, 6);
}

export function readSitemap(xml: string): ShopProduct[] {
  return xml.split("<url>").slice(1).flatMap((entry) => {
    const page = photoPage(decodeEntities(entry.match(/<loc>([^<]+)<\/loc>/)?.[1] ?? ""))?.page;
    if (!page) return [];
    // A product without a picture has no title here, but its address is its name.
    const title = text(entry.match(/<image:title>([^<]*)<\/image:title>/)?.[1] ?? "");
    const image = decodeEntities(entry.match(/<image:loc>([^<]+)<\/image:loc>/)?.[1] ?? "").trim();
    return [{ page, title: title || slugName(page), ...(image.startsWith("https://cdn.shopify.com/") ? { image: `${image}${image.includes("?") ? "&" : "?"}width=400` } : {}) }];
  });
}

function slugName(page: string): string {
  const slug = page.split("/").pop() ?? "";
  try {
    return decodeURIComponent(slug).replace(/-/g, " ");
  } catch {
    return slug.replace(/-/g, " ");
  }
}

export function readPerfumersWorld(html: string): ShopProduct[] {
  const pages = new Map<string, ShopProduct>();
  let before = 0;
  for (const m of html.matchAll(/view\.php\?pro_id=(\w+)" title="View"(?:(?!pro_id=)[\s\S]){0,800}?class="material-name">([^<]+)</g)) {
    // A product's picture stands just above its link; the last one before it is its own.
    const src = [...html.slice(before, m.index).matchAll(/<img src="(images\/product\/[^"]+)"/g)].pop()?.[1];
    before = m.index + m[0].length;
    const image = src && !/nopicture/i.test(src) ? new URL(decodeEntities(src), "https://www.perfumersworld.com/").toString() : undefined;
    pages.set(m[1], { title: text(m[2]), page: `https://www.perfumersworld.com/view.php?pro_id=${m[1]}`, ...(image ? { image } : {}) });
  }
  return [...pages.values()];
}

export function readPerfumersApprentice(html: string): ShopProduct[] {
  const found = html.matchAll(/<a href="(\/p-\d+-[^"/]+\.aspx)">(?:(?!<\/a>)[\s\S])*?<h2>([\s\S]*?)<\/h2>/g);
  return [...found].map((m) => ({ title: text(m[2]).replace(/\s*\*+$/, ""), page: `https://shop.perfumersapprentice.com${m[1]}` }));
}

/** What to look for: names split at commas, without what is in brackets. */
export const searchTerms = (query: string) =>
  [...new Set(query.replace(/\([^)]*\)/g, " ").split(/[,;/\n]/).map((t) => t.replace(/\s+/g, " ").trim().slice(0, 80)))].filter((t) => words(t).join("").length > 1).slice(0, 4);

/** Words of a name, without trade marks and accents. "EO" is how the bench writes "essential oil". */
const words = (name: string): string[] =>
  (name.replace(/[®™©]/g, " ").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\beo\b/g, "essential oil").match(/[a-z0-9]+/g) ?? []);
const GENERIC = new Set(["oil", "essential", "absolute", "natural", "extract", "crystals", "pure"]);

const MAKERS = new Set(["firmenich", "dsm", "givaudan", "iff", "symrise", "basf", "drt", "takasago", "kao", "robertet", "bulkaroma"]);
/** A name down to what tells it apart: no maker, no Bulkaroma stock code such as PK-100AU, and "essential oil" the same as "oil". */
const core = (name: string) => words(name.replace(/\bP[A-Z]-\d+[A-Z]{2}\b/g, " ")).filter((w) => !MAKERS.has(w) && w !== "essential");

/** What to look for when a material's photo is wanted by name. A comma in its name does not split it: "Cedarwood, Virginia" is one thing. */
export const nameTerms = (name: string, synonym: string) =>
  // The name as written comes last, for a shop that writes the bracketed part too.
  [...new Set([...searchTerms(`${name.replace(/[,;/]/g, " ")}, ${synonym}`), name].map((t) => core(t).join(" ")))].filter(Boolean);

/** Whether a shop's product is called exactly one of these, makers aside. "Hedione HC" is not "Hedione", nor is "Hedione 10% in DPG". */
export const sameName = (terms: string[], title: string) => terms.some((t) => core(t).join("") === core(title).join(""));

/** The best product with a picture under a material's names: an exact name at any shop, in the owner's order, before a near one. */
export function bestByName(terms: string[], shops: { shop: string; products: ShopProduct[] }[]): { hit: ShopHit; exact: boolean } | null {
  const hits = shops.flatMap(({ shop, products }) => matchProducts(terms, products.filter((p) => p.image)).map((p) => ({ ...p, shop })));
  const exact = hits.find((h) => sameName(terms, h.title));
  const hit = exact ?? hits[0];
  return hit ? { hit, exact: !!exact } : null;
}

export const MAX_HITS = 8;

/** The products a shop has under any of the terms, closest name first. A person picks: Hedione and Hedione HC both answer "Hedione". */
export function matchProducts(terms: string[], products: ShopProduct[]): ShopProduct[] {
  const scored = new Map<string, { product: ShopProduct; score: number }>();
  const look = (wanted: string[], penalty: number) => {
    if (wanted.length === 0) return;
    const joined = wanted.join("");
    for (const product of products) {
      const has = words(product.title);
      const whole = wanted.every((w) => has.includes(w));
      // "IsoE Super" and "Iso E Super" are one name.
      if (!whole && !(joined.length >= 6 && has.join("").includes(joined))) continue;
      const score = penalty + Math.abs(has.length - wanted.length) + (whole ? 0 : 10);
      if (score < (scored.get(product.page)?.score ?? Infinity)) scored.set(product.page, { product, score });
    }
  };
  for (const term of terms) look(words(term), 0);
  if (scored.size === 0) for (const term of terms) look(words(term).filter((w) => !GENERIC.has(w)), 20);
  return [...scored.values()].sort((a, b) => a.score - b.score).slice(0, MAX_HITS).map((s) => s.product);
}

/** One product, whatever region or extras its link carries. */
export const productKey = (link: string) => (photoPage(link)?.page ?? link.trim()).replace(/^https:\/\/(?:www\.)?([^/]+)\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?/i, "$1/").toLowerCase();

const letters = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * The supplier list with the chosen products in it. A row for the same shop
 * that has no link gets the link and nothing else; otherwise a row is added.
 * Costing follows the primary row, so a first row carries over the price the
 * material already had, and an existing primary is never changed.
 */
export function addFound(suppliers: SupplierOffer[], hits: ShopHit[], saved: { amount: number; currency: string }): SupplierOffer[] {
  const next = suppliers.map((o) => ({ ...o }));
  for (const hit of hits) {
    if (next.some((o) => o.url && productKey(o.url) === productKey(hit.page))) continue;
    const row = next.find((o) => !o.url?.trim() && letters(o.name) === letters(hit.shop));
    if (row) {
      row.url = hit.page;
      continue;
    }
    const first = next.length === 0;
    const keep = first && saved.amount > 0;
    next.push({
      name: hit.shop,
      url: hit.page,
      pricePerG: 0,
      sourceAmount: keep ? saved.amount : 0,
      sourceCurrency: keep ? saved.currency : "AED",
      ...(keep ? { packSizeG: 1 } : {}),
      preferred: first,
    });
  }
  return next;
}
