import { CURRENCIES } from "./currency";
import { decodeEntities } from "./goodScents";
import { addedSuppliers, hostOf } from "./suppliers";

/** One pack a shop sells, priced in whatever currency its page uses. */
export interface ShopPack {
  label: string;
  grams: number;
  price: number;
  inStock: boolean;
  /** Sold by the gram, so the price is for one gram and any amount can be bought. */
  perGram?: true;
}

const SHOPS: Record<string, string> = {
  "bulkaroma.com": "Bulkaroma",
  "aromology.com": "Aromology",
  "fraterworks.com": "Fraterworks",
};

/** The shop and clean page address behind a product link, or null when it is not one we can read. The region in the link (/en-us/) stays, since it sets the price. */
export function shopProduct(link: string): { shop: string; page: string } | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  const host = hostOf(url.href);
  const shop = SHOPS[host] ?? addedSuppliers().find((s) => s.reads && hostOf(s.site) === host)?.name;
  const path = url.pathname.match(/^(\/[a-z]{2}(?:-[a-z]{2})?)?(?:\/collections\/[^/]+)?\/products\/([^/]+?)(?:\.js)?\/?$/i);
  if (url.protocol !== "https:" || !shop || !path) return null;
  return { shop, page: `https://${url.hostname}${path[1] ?? ""}/products/${path[2]}` };
}

/** Whether a shop's product pages are laid out in a way readShopInfo knows. An added shop's page is left to the AI reader. */
export const knownLayout = (shop: string) => Object.values(SHOPS).includes(shop);

/** Shops without product data to read, only a page. Their prices are not read this way. */
const PAGE_SHOPS: Record<string, string> = {
  "perfumersworld.com": "PerfumersWorld",
  "shop.perfumersapprentice.com": "Perfumer's Apprentice",
};

/** The shop behind a link whose product details can be read without AI, or null. `plain` is a page without product data. */
export function infoPage(link: string): { shop: string; page: string; plain: boolean } | null {
  const product = shopProduct(link);
  if (product) return knownLayout(product.shop) ? { ...product, plain: false } : null;
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  const shop = PAGE_SHOPS[hostOf(url.href)];
  return shop && url.protocol === "https:" && url.pathname !== "/" ? { shop, page: url.href, plain: true } : null;
}

/** The link a lookup reads: one the app can read itself if there is one, the preferred supplier's first. */
export function lookupLink(suppliers: { url?: string; preferred?: boolean }[]): string {
  const links = [...suppliers].sort((a, b) => Number(!!b.preferred) - Number(!!a.preferred)).flatMap((s) => s.url?.trim() || []);
  return links.find((l) => infoPage(l)) ?? links[0] ?? "";
}

/** Grams in a pack's name. Null when it does not plainly say, as with "10 ml" or "2 x 10g". */
export function packGrams(name: string): number | null {
  if (/\d\s*[x×]\s*\d/i.test(name)) return null;
  const found = name.replace(/(\d),(?=\d{3}\b)/g, "$1").match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|g|gr|gms?|grams?)\b/i);
  const grams = found ? Number(found[1]) * (/^k/i.test(found[2]) ? 1000 : 1) : 0;
  return grams > 0 ? grams : null;
}

/** The packs in a shop's product data, smallest first. */
export function readPacks(product: unknown): ShopPack[] {
  const { title, variants } = (product ?? {}) as { title?: unknown; variants?: unknown };
  if (!Array.isArray(variants)) return [];
  return variants
    .flatMap((v: { title?: unknown; price?: unknown; available?: unknown }) => {
      const name = String(v?.title ?? "");
      const label = name === "Default Title" ? String(title ?? "") : name;
      const grams = packGrams(label);
      const price = Number(v?.price) / 100;
      return grams && price > 0 ? [{ label: label.slice(0, 80), grams, price, inStock: v.available === true }] : [];
    })
    .sort((a, b) => a.grams - b.grams || a.price - b.price);
}

/** The packs and currency on a page of a shop without product data: PerfumersWorld or Perfumer's Apprentice. Both label their prices in the page. */
export function readPagePacks(shop: string, page: string, html: string): { packs: ShopPack[]; currency: string } {
  const value = (part: string, prop: string) => decodeEntities(part.match(new RegExp(`itemprop="${prop}"\\s+content="([^"]*)"`, "i"))?.[1] ?? "").trim();
  const offers = html.split(/itemprop="offers"/i).slice(1);
  const found = offers.flatMap((part): (ShopPack & { code: string })[] => {
    const price = Number(value(part, "price"));
    const code = value(part, "priceCurrency");
    if (!(price > 0)) return [];
    if (shop === "PerfumersWorld") {
      // Another unit, such as a kit sold by the piece, is left for the owner to type.
      if (!/pw-price-unit">\s*\/\s*gram\s*</i.test(part)) return [];
      return [{ label: "1 g", grams: 1, price, inStock: /schema\.org\/InStock/i.test(part), perGram: true, code }];
    }
    // Only this product's own packs count. The size ends the name: "Ambroxan 30g (1.05 oz)".
    if (value(part, "productID") !== page.match(/\/p-(\d+)-/i)?.[1]) return [];
    const label = value(part, "name").match(/(?:^|\s)([\d.,]+\s*(?:kg|g|grams?))\s*(?:\([^()]*\))?$/i)?.[1] ?? "";
    const grams = packGrams(label);
    return grams ? [{ label, grams, price, inStock: /add to cart/i.test(part), code }] : [];
  });
  const [code, ...others] = new Set(found.map((p) => p.code));
  return {
    packs: found.map((p): ShopPack => ({ label: p.label, grams: p.grams, price: p.price, inStock: p.inStock, ...(p.perGram && { perGram: true }) })).sort((a, b) => a.grams - b.grams || a.price - b.price),
    currency: others.length === 0 && CURRENCIES.some((c) => c.code === code) ? code : "",
  };
}

/** The packs of the size in the row, or every pack while no size is typed. A price per gram is worked out for the row's grams. */
export const packsFor = (packs: ShopPack[], grams: number | undefined): ShopPack[] =>
  grams && grams > 0
    ? packs.flatMap((p) =>
        p.perGram ? { ...p, label: `${grams} g at ${p.price} per gram`, grams, price: Number((p.price * grams).toFixed(4)) } : p.grams === grams ? p : [],
      )
    : packs;

/** The page's currency, or "" unless it quotes one of these very prices in a single currency we know. */
export function pageCurrency(html: string, packs: ShopPack[]): string {
  const codes = new Set([...html.matchAll(/"priceCurrency"\s*:\s*"([A-Z]{3})"/g)].map((m) => m[1]));
  const prices = [...html.matchAll(/"(?:price|lowPrice|highPrice)"\s*:\s*"?(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  const [code] = codes;
  const agrees = packs.some((p) => prices.some((x) => Math.abs(x - p.price) < 0.005));
  return codes.size === 1 && agrees && CURRENCIES.some((c) => c.code === code) ? code : "";
}
