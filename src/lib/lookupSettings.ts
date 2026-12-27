/** Where a material's details can be looked up. */
export const SOURCES = {
  shop: { label: "Supplier page", help: "The material's own product link. No AI." },
  goodscents: { label: "The Good Scents Company", help: "Odour, FEMA number and use. No AI." },
  pubchem: { label: "PubChem", help: "CAS number and chemical names, with Wikipedia. No AI." },
  ai: { label: "AI", help: "Only asked when nothing else finds the material. Uses your AI limit." },
} as const;
export type SourceKey = keyof typeof SOURCES;

export interface LookupSettings {
  order: { key: SourceKey; on: boolean }[];
  /** PubChem also fills what the others left blank, instead of only standing in for them. */
  pubchemFills: boolean;
}

export const DEFAULT_LOOKUP: LookupSettings = {
  order: [
    { key: "shop", on: true },
    { key: "goodscents", on: true },
    { key: "pubchem", on: true },
    { key: "ai", on: false },
  ],
  pubchemFills: false,
};

/** The saved order. Anything malformed or missing falls back to the default rather than breaking lookups. */
export function parseLookup(saved: string | null | undefined): LookupSettings {
  let raw: { order?: unknown; pubchemFills?: unknown } | null = null;
  try {
    raw = JSON.parse(saved || "{}");
  } catch {}
  const order: LookupSettings["order"] = [];
  for (const step of Array.isArray(raw?.order) ? raw.order : []) {
    const key = (step as { key?: unknown } | null)?.key;
    if (typeof key === "string" && Object.hasOwn(SOURCES, key) && !order.some((s) => s.key === key)) order.push({ key: key as SourceKey, on: (step as { on?: unknown }).on === true });
  }
  if (!order.some((s) => s.on)) return DEFAULT_LOOKUP;
  // A source added to the app later joins at the end, switched off.
  for (const s of DEFAULT_LOOKUP.order) if (!order.some((o) => o.key === s.key)) order.push({ ...s, on: false });
  return { order, pubchemFills: raw?.pubchemFills === true };
}
