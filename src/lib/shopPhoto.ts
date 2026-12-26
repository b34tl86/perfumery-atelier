import { decodeEntities } from "./goodScents";
import { shopProduct } from "./shopPrice";
import { addedSuppliers } from "./suppliers";

/** A photo found on a shop's page, ready to look at. Nothing is saved until the material is. */
export interface ShopPhoto {
  dataUrl: string;
  shop: string;
  page: string;
  /** What the shop calls the product. */
  title: string;
  /** The shop's name for it shares no word with the material's, so a person has to decide. */
  doubtful: boolean;
}

/** The owner's order: the first shop with a photo wins. Shops added in Settings come after these. */
const PHOTO_SHOPS = ["Fraterworks", "Aromology", "Perfumer's Apprentice", "PerfumersWorld", "Bulkaroma"];

/** Every shop that can be read. */
export const readableShops = () => [...PHOTO_SHOPS, ...addedSuppliers().filter((s) => s.reads).map((s) => s.name)];

/** The shop and page behind a product link, for every shop photos are read from. */
export function photoPage(link: string): { shop: string; page: string } | null {
  const known = shopProduct(link);
  if (known) return known;
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.hostname === "shop.perfumersapprentice.com" && /^\/p-\d+-[^/]+\.aspx$/i.test(url.pathname)) {
    return { shop: "Perfumer's Apprentice", page: url.origin + url.pathname };
  }
  const id = url.searchParams.get("pro_id");
  if (/^(?:www\.)?perfumersworld\.com$/.test(url.hostname) && url.pathname === "/view.php" && id && /^\w+$/.test(id)) {
    return { shop: "PerfumersWorld", page: `${url.origin}/view.php?pro_id=${id}` };
  }
  return null;
}

/** One page per shop, best shop first. */
export function photoPages(links: string[]): { shop: string; page: string }[] {
  const pages = links.flatMap((l) => photoPage(l) ?? []);
  return readableShops().flatMap((shop) => pages.find((p) => p.shop === shop) ?? []);
}

/** The product's name and photo address in what a shop sent: product data from the Shopify shops, a page from the others. */
export function readPhoto(shop: string, page: string, body: string): { title: string; image: string | null } {
  if (shopProduct(page)) {
    const p = JSON.parse(body) as { title?: unknown; featured_image?: unknown };
    if (typeof p.featured_image !== "string" || !p.featured_image) return { title: String(p.title ?? ""), image: null };
    const url = new URL(p.featured_image, page);
    url.searchParams.set("width", "400");
    return { title: String(p.title ?? ""), image: url.toString() };
  }
  const title = decodeEntities(body.match(/<title[^>]*>([^<]*)/i)?.[1] ?? "").replace(/^Perfumers Apprentice - |\s*\|.*$|\s*\*+\s*$/g, "").trim();
  const src =
    shop === "PerfumersWorld"
      ? body.match(/<img\b[^>]*itemprop="image"[^>]*>/i)?.[0].match(/\bsrc="([^"]+)"/i)?.[1]
      : // The page also shows other products, so only the picture carrying this product's number counts.
        body.match(new RegExp(`/images/product/medium/${page.match(/\/p-(\d+)-/i)?.[1]}\\.(?:jpe?g|png)`, "i"))?.[0];
  return { title, image: src && !/nopicture/i.test(src) ? new URL(decodeEntities(src), page).toString() : null };
}

const COMMON = new Set(["oil", "essential", "absolute", "natural", "alcohol", "acid", "extract", "crystals", "synthetic", "pure", "accord", "base", "the"]);
const words = (text: string) => (text.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !COMMON.has(w));

/** Whether a shop's product name shares a telling word with the material's. A name with none to compare passes. */
export function namesAgree(ours: string, theirs: string): boolean {
  const known = new Set(words(ours));
  return known.size === 0 || words(theirs).some((w) => known.has(w));
}

export const MAX_PHOTO_BYTES = 600_000;

/** Photos sent in one request, so even the largest stay within the 4.5 MB a hosted request may carry. */
export const PHOTOS_AT_ONCE = 4;

/** What the bytes are, whatever the sender calls them. Null unless JPEG, PNG or WebP. */
export function photoType(bytes: Uint8Array): string | null {
  const text = String.fromCharCode(...bytes.slice(0, 12));
  if (text.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (text.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  return text.startsWith("RIFF") && text.slice(8) === "WEBP" ? "image/webp" : null;
}
