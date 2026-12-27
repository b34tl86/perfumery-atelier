import { FAMILIES, TYPES, labelize } from "./format";
import { SUB_FAMILIES, readSpec } from "./materialSpec";

/** The lists kept in Settings. "sub" is the sub-family. */
export const LIST_KEYS = ["maker", "origin", "type", "family", "sub"] as const;
export type ListKey = (typeof LIST_KEYS)[number];
/** Names per list. A sub-family belongs to a family, so its name here is "family|sub-family". */
export type Lists = Record<ListKey, string[]>;

export interface ListedMaterial {
  maker: string | null;
  origin: string | null;
  type: string;
  family: string;
  tags: string[];
}

export interface ListRow {
  id: string;
  materials: number;
  accords: number;
  /** In use, but not kept in Settings yet. */
  isNew: boolean;
  /** Part of the app: icons, colours and lookups rely on it. */
  builtIn: boolean;
}

export const MAX_NAME = 80;
const BUILT_IN: Partial<Record<ListKey, readonly string[]>> = { type: TYPES, family: FAMILIES };
const DEFAULT_SUBS = Object.entries(SUB_FAMILIES).flatMap(([f, subs]) => subs.map((s) => `${f}|${s}`));

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}|]/gu, "");
/** The same name, whatever its capitals, spaces and punctuation. */
export const sameName = (a: string, b: string) => letters(a) === letters(b);

const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
/** A typed name as it is stored. Types and families are stored like "essential-oil". */
export function cleanName(key: ListKey, typed: string): string {
  if (key === "type" || key === "family") return slug(typed);
  const text = typed.replace(/\|/g, " ").replace(/\s+/g, " ").trim();
  return key === "sub" ? text.toLowerCase() : text;
}

export const familyOf = (id: string) => id.slice(0, id.indexOf("|"));
export const nameOf = (key: ListKey, id: string) => (key === "sub" ? id.slice(id.indexOf("|") + 1) : id);
export const showName = (key: ListKey, id: string) => (key === "maker" || key === "origin" ? id : labelize(nameOf(key, id)));

/** What a material holds in one list, as that list's id. Blank when nothing. */
export function idIn(key: ListKey, m: ListedMaterial): string {
  if (key === "sub") {
    const sub = cleanName("sub", readSpec(m.tags).subFamily ?? "");
    return sub && `${m.family}|${sub}`;
  }
  return m[key]?.trim() ?? "";
}

/** The names kept in Settings. Anything malformed is left out rather than breaking every page. */
export function parseLists(saved: string | null | undefined): Lists {
  let raw: Partial<Record<ListKey, unknown>> = {};
  try {
    raw = (JSON.parse(saved || "{}") as typeof raw | null) ?? {};
  } catch {}
  const names = (key: ListKey) => {
    const list = raw[key];
    return Array.isArray(list) ? list.filter((n): n is string => typeof n === "string" && n.trim() !== "" && (key !== "sub" || /^[^|]+\|[^|]+$/.test(n))) : null;
  };
  return {
    maker: names("maker") ?? [],
    origin: names("origin") ?? [],
    type: names("type") ?? [],
    family: names("family") ?? [],
    // The app's suggestions are only a start: once saved, the list is the owner's.
    sub: names("sub") ?? DEFAULT_SUBS,
  };
}

/** One list for Settings: new names first, then by name. */
export function listRows(key: ListKey, materials: ListedMaterial[], accords: { family: string }[], kept: Lists): ListRow[] {
  const builtIn = BUILT_IN[key] ?? [];
  const known = new Set([...builtIn, ...kept[key]]);
  const rows = new Map<string, ListRow>();
  const row = (id: string) => {
    const r = rows.get(id) ?? { id, materials: 0, accords: 0, isNew: !known.has(id), builtIn: builtIn.includes(id) };
    rows.set(id, r);
    return r;
  };
  known.forEach(row);
  for (const m of materials) {
    const id = idIn(key, m);
    if (id) row(id).materials++;
  }
  if (key === "family") for (const a of accords) if (a.family) row(a.family).accords++;
  return [...rows.values()].sort((a, b) => Number(b.isNew) - Number(a.isNew) || a.id.localeCompare(b.id));
}

/** Every known name, the most used first, so a typed name takes the usual spelling. */
export function namesIn(materials: ListedMaterial[], accords: { family: string }[], kept: Lists): Lists {
  const names = (key: ListKey) => listRows(key, materials, accords, kept).sort((a, b) => b.materials - a.materials).map((r) => r.id);
  return { maker: names("maker"), origin: names("origin"), type: names("type"), family: names("family"), sub: names("sub") };
}

/** A name in the spelling already in the list, or as typed when it is new. */
export const spell = (name: string, known: readonly string[]) => (known.includes(name) ? name : (known.find((k) => sameName(k, name)) ?? name));

/** A material's names in the spelling already used. Fields it does not carry are left alone. */
export function spellMaterial<T extends Partial<Omit<ListedMaterial, "tags">>>(row: T, names: Lists): T {
  const out: Partial<Record<ListKey, string>> = {};
  for (const key of ["maker", "origin", "type", "family"] as const) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) out[key] = spell(cleanName(key, value), names[key]);
  }
  return { ...row, ...out };
}

/** What stops a name being added, or null. `id` is already clean. */
export function nameProblem(key: ListKey, id: string, rows: { id: string }[]): string | null {
  const name = nameOf(key, id);
  if (!letters(name)) return "Enter a name.";
  if (name.length > MAX_NAME) return `Use a name of ${MAX_NAME} letters or fewer.`;
  const same = rows.find((r) => sameName(r.id, id));
  return same ? `${showName(key, same.id)} is already in the list.` : null;
}

/** The kept names after everything called `from` became `to`. A family takes its sub-families along. */
export function keptAfter(key: ListKey, kept: Lists, from: string, to: string): Lists {
  const next = { ...kept, [key]: [...new Set([...kept[key].filter((id) => id !== from), to])] };
  if (key === "family") next.sub = [...new Set(next.sub.map((id) => (familyOf(id) === from ? `${to}|${nameOf("sub", id)}` : id)))];
  return next;
}

// ponytail: one list per running copy, like lib/suppliers.ts, since the app has one owner. The layout sets it; pass it along instead if there are ever several houses.
let current: Lists = { maker: [], origin: [], type: [...TYPES], family: [...FAMILIES], sub: DEFAULT_SUBS };
export const setListNames = (lists: Lists) => {
  current = lists;
};
export const listNames = (key: ListKey): string[] => current[key];

const menu = (builtIn: readonly string[], key: ListKey) => [...builtIn, ...current[key].filter((n) => !builtIn.includes(n)).sort()];
/** What a type or family menu offers: the app's own in their usual order, then the added ones. */
export const typeNames = () => menu(TYPES, "type");
export const familyNames = () => menu(FAMILIES, "family");
export const subFamilyNames = (family: string) => current.sub.filter((id) => familyOf(id) === family).map((id) => nameOf("sub", id)).sort();

/** A type or family read from a file or a lookup: one already known, or a new one when it reads like a name. */
export function readName(key: "type" | "family", raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = cleanName(key, raw);
  if (!name || name.length > 30 || !/\p{L}/u.test(name) || /^(?:null|none|unknown|n-a|other)$/.test(name)) return null;
  return spell(name, key === "type" ? typeNames() : familyNames());
}
