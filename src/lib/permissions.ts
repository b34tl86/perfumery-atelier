import type { WhereUsed } from "@/db/queries";

/**
 * What each person may do, module by module. Kept free of server imports so
 * the browser can use the same rules to decide what to show; the server
 * applies them through requireAccess in lib/auth.
 */

export const MODULES = [
  { key: "materials", label: "Materials" },
  { key: "shopping", label: "Shopping" },
  { key: "oils", label: "Inspired Oils" },
  { key: "formulas", label: "Formulas" },
  { key: "accords", label: "Accords" },
  { key: "evaluations", label: "Evaluations" },
  { key: "production", label: "Production" },
  { key: "labels", label: "Labels" },
  { key: "feeds", label: "Feeds" },
  { key: "settings", label: "Settings" },
] as const satisfies { key: string; label: string }[];

export type ModuleKey = (typeof MODULES)[number]["key"];

/** Each level includes the ones before it. */
const LEVELS = ["none", "view", "edit", "full"] as const;
export type Level = (typeof LEVELS)[number];
export type Need = Exclude<Level, "none">;
export type Permissions = Record<ModuleKey, Level>;

const each = (level: (key: ModuleKey) => Level) =>
  Object.fromEntries(MODULES.map(({ key }) => [key, level(key)])) as Permissions;

export const ALL_FULL: Permissions = each(() => "full");
export const INVITE_DEFAULT: Permissions = each((key) => (key === "settings" ? "none" : "view"));

/** Reads saved permissions, as JSON text or an object. Anything missing or unreadable is no access. */
export function parsePermissions(saved: unknown): Permissions {
  let from = saved;
  if (typeof saved === "string") {
    try {
      from = JSON.parse(saved);
    } catch {
      from = null;
    }
  }
  const given = (from ?? {}) as Record<string, unknown>;
  return each((key) => LEVELS.find((level) => level === given[key]) ?? "none");
}

export const allows = (p: Permissions, module: ModuleKey, need: Need): boolean =>
  LEVELS.indexOf(p[module]) >= LEVELS.indexOf(need);

/** What opening one module also shows of others. Evaluations and Settings show names only. */
export const SHOWS: Record<ModuleKey, ModuleKey[]> = {
  materials: [],
  shopping: ["materials"],
  oils: ["materials"],
  formulas: ["materials", "accords"],
  accords: ["materials"],
  evaluations: ["formulas", "accords"],
  production: ["formulas", "accords", "materials", "oils"],
  labels: [],
  feeds: [],
  settings: ["materials", "accords"],
};

/** Whether somebody may know the names in a module: they can open it, or a module that shows them. */
export const mayName = (p: Permissions, module: ModuleKey): boolean =>
  MODULES.some(({ key }) => allows(p, key, "view") && (key === module || SHOWS[key].includes(module)));

const MODULE_OF = new Map<unknown, ModuleKey>([
  ["formula", "formulas"],
  ["formulas", "formulas"],
  ["accord", "accords"],
  ["accords", "accords"],
  ["ingredient", "materials"],
  ["ingredients", "materials"],
  ["inspiredOil", "oils"],
  ["inspiredOils", "oils"],
  ["bottlings", "oils"],
  ["batches", "production"],
]);

/** The module a record's type belongs to, or null for a type the app does not know. */
export const moduleOf = (type: unknown): ModuleKey | null => MODULE_OF.get(type) ?? null;

/** Where a material is used, with only a number for what this person may not see. */
export function visibleUse(p: Permissions, used: WhereUsed) {
  const formulas = mayName(p, "formulas");
  const accords = mayName(p, "accords");
  const batches = allows(p, "production", "view");
  return {
    formulas: formulas ? used.formulas : [],
    accords: accords ? used.accords : [],
    batches: batches ? used.batches : [],
    lastUsed: batches ? used.lastUsed : null,
    hidden: {
      formulas: formulas ? 0 : used.formulas.length,
      accords: accords ? 0 : used.accords.length,
      batches: batches ? 0 : used.batches.length,
    },
  };
}
export type VisibleUse = ReturnType<typeof visibleUse>;
