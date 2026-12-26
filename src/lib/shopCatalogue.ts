import "server-only";

import { unstable_cache } from "next/cache";
import { listSite, matchProducts, readPerfumersApprentice, readPerfumersWorld, readSitemap, readSitemapIndex, searchLink, type ShopProduct } from "./shopSearch";
import { fetchSupplierList } from "./supplierSource";

const DAY = 86_400;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

const kept = unstable_cache(
  async (shop: string, site: string | undefined): Promise<ShopProduct[]> => {
    let products: ShopProduct[] = [];
    if (shop === "PerfumersWorld") {
      // Its search page carries the whole range, whatever is asked for.
      products = readPerfumersWorld(await fetchSupplierList(searchLink(shop, "iso e super")));
    } else {
      if (!site) throw new Error(`${shop} has no product list.`);
      for (const list of readSitemapIndex(await fetchSupplierList(`${site}/sitemap.xml`), site)) {
        await pause(1000);
        products.push(...readSitemap(await fetchSupplierList(list)));
      }
    }
    if (products.length === 0) throw new Error(`${shop} sent no products.`);
    return products;
  },
  ["shop-catalogue-2"],
  { revalidate: DAY },
);

/** Every product a shop lists. Read once a day; a failed read is not kept. */
export const catalogue = (shop: string) => kept(shop, listSite(shop));

const apprentice = unstable_cache(
  async (term: string) => readPerfumersApprentice(await fetchSupplierList(searchLink("Perfumer's Apprentice", term))),
  ["shop-apprentice-1"],
  { revalidate: DAY },
);

export async function searchShop(shop: string, terms: string[]): Promise<ShopProduct[]> {
  if (shop !== "Perfumer's Apprentice") return matchProducts(terms, await catalogue(shop));
  const products: ShopProduct[] = [];
  for (const [k, term] of terms.slice(0, 2).entries()) {
    // This shop asks for five seconds between requests.
    if (k > 0) await pause(5000);
    products.push(...(await apprentice(term)));
  }
  return matchProducts(terms, products);
}
