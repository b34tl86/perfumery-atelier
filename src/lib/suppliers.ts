/** A supplier in the owner's list. */
export interface Supplier {
  name: string;
  /** Where its site is, such as "https://www.example.com". Blank for one without a website. */
  site: string;
  /** Its prices, product list and photos can be read. */
  reads: boolean;
}

/** The suppliers the app can read by itself. */
export const BUILT_IN: Supplier[] = [
  { name: "Bulkaroma", site: "https://bulkaroma.com", reads: true },
  { name: "PerfumersWorld", site: "https://www.perfumersworld.com", reads: true },
  { name: "Fraterworks", site: "https://fraterworks.com", reads: true },
  { name: "Aromology", site: "https://aromology.com", reads: true },
  { name: "Perfumer's Apprentice", site: "https://shop.perfumersapprentice.com", reads: true },
];

export const MAX_SUPPLIERS = 40;

// ponytail: one list per running copy, since the app has one owner. The layout sets it in the browser and loadSuppliers() on the server; pass it along instead if there are ever several houses.
let added: Supplier[] = [];
export const addedSuppliers = () => added;
export const setAddedSuppliers = (list: Supplier[]) => {
  added = list;
};

/** The suppliers saved in Settings. Anything malformed is left out rather than breaking every page. */
export function parseSuppliers(saved: string | null | undefined): Supplier[] {
  try {
    const list: unknown = JSON.parse(saved || "[]");
    if (!Array.isArray(list)) return [];
    return list.flatMap((s: Partial<Supplier> | null) => {
      if (!s || typeof s.name !== "string" || !s.name.trim()) return [];
      const site = typeof s.site === "string" ? (siteOf(s.site) ?? "") : "";
      return [{ name: s.name, site, reads: s.reads === true && site !== "" }];
    });
  } catch {
    return [];
  }
}

/** The clean address of a typed website: "shop.com/en" is "https://shop.com". Null when it is not a public site's address. */
export function siteOf(typed: string): string | null {
  const text = typed.trim();
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    const named = /^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(url.hostname);
    return named && /^https?:$/.test(url.protocol) && !url.port && !url.username && !url.password ? `https://${url.hostname}` : null;
  } catch {
    return null;
  }
}

/** A site's name without "www.", which is how two links to one shop are matched. */
export const hostOf = (address: string): string => {
  try {
    return new URL(address).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};

const letters = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** One letter added, missing or different, as in "BurlkAroma". Short names are too alike to guess. */
function nearly(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let k = 0;
  while (k < a.length && a[k] === b[k]) k++;
  return a.slice(k + (a.length >= b.length ? 1 : 0)) === b.slice(k + (b.length >= a.length ? 1 : 0));
}

/** The supplier in a list that a material's row belongs to: by its link, then its name, then a name one letter off. */
export function supplierFor(row: { name?: string | null; url?: string | null }, list: Supplier[]): Supplier | undefined {
  const host = hostOf(row.url ?? "");
  const name = letters(row.name ?? "");
  return (
    list.find((s) => host && host === hostOf(s.site)) ??
    list.find((s) => name && name === letters(s.name)) ??
    list.find((s) => nearly(name, letters(s.name)))
  );
}

/** What stops a supplier being added, in words for the owner, or null. */
export function supplierProblem(name: string, site: string | null, list: Supplier[]): string | null {
  if (!letters(name)) return "Enter the supplier's name.";
  if (name.length > 60) return "Use a name of 60 letters or fewer.";
  if (site === null) return "That website address is not valid. Use one like www.example.com, or leave it empty.";
  const same = list.find((s) => letters(s.name) === letters(name) || (site && hostOf(s.site) === hostOf(site)));
  if (same) return `${same.name} is already in the list.`;
  return list.length >= BUILT_IN.length + MAX_SUPPLIERS ? `The list holds up to ${MAX_SUPPLIERS} added suppliers.` : null;
}

export interface SupplierRow extends Supplier {
  /** How many materials name it. */
  materials: number;
  /** From the app, from Settings, or only named in a material. */
  from: "app" | "settings" | "materials";
}

/** Every supplier with how many materials use it: the app's own, the added ones, then names only found in materials. */
export function supplierRows(materials: { supplier?: string | null; suppliers?: { name?: string | null; url?: string | null }[] | null }[], mine: Supplier[]): SupplierRow[] {
  const rows: SupplierRow[] = [
    ...BUILT_IN.map((s) => ({ ...s, materials: 0, from: "app" as const })),
    ...mine.map((s) => ({ ...s, materials: 0, from: "settings" as const })),
  ];
  for (const material of materials) {
    const used = new Set<Supplier>();
    // An older material may name its supplier only in the main field.
    for (const offer of material.suppliers?.length ? material.suppliers : [{ name: material.supplier, url: null }]) {
      let row = supplierFor(offer, rows) as SupplierRow | undefined;
      if (!row && letters(offer.name ?? "")) {
        row = { name: offer.name!.trim(), site: siteOf(hostOf(offer.url ?? "")) ?? "", reads: false, materials: 0, from: "materials" };
        rows.push(row);
      }
      if (row && !used.has(row)) {
        used.add(row);
        row.materials++;
      }
    }
  }
  return rows;
}
