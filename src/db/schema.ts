import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { BatchRecord } from "@/lib/batchRecord";
import type { DeliveryRecord } from "@/lib/delivery";

/**
 * A component line inside an accord or a formula.
 * Stored as jsonb: components are always read and written as a complete
 * formula unit, so a child table would only add orphan-row sync risk.
 * Reverse lookups ("where is this material used") run as a jsonb containment
 * query — see `whereUsed` in src/db/queries.ts.
 */
export type Component = {
  refId: string;
  kind: "ingredient" | "accord";
  /** Relative parts. Percentages are always derived, never stored. */
  parts: number;
  /** Dilution this line is dosed at, percent. Falls back to the material's. */
  dilution?: number;
  comment?: string;
};

/** One purchasing option for a material. A material may have several. */
export type SupplierOffer = {
  name: string;
  /** Price per gram, normalised to AED. */
  pricePerG: number;
  /** What was actually typed, kept for audit. */
  sourceCurrency?: string;
  sourceAmount?: number;
  /** Pack size sold, grams — what you actually have to buy. */
  packSizeG?: number;
  sku?: string;
  url?: string;
  leadTimeDays?: number;
  /** The offer that drives costing. Exactly one should be true. */
  preferred?: boolean;
  notes?: string;
};

export const ingredients = pgTable(
  "ingredients",
  {
    id: text("id").primaryKey(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    name: text("name").notNull(),
    synonym: text("synonym"),
    cas: text("cas"),
    /** essential-oil | absolute | aroma-chemical | resinoid | tincture | co2-extract | base | solvent */
    type: text("type").notNull().default("aroma-chemical"),
    family: text("family").notNull().default("woody"),
    /** top | heart | base */
    note: text("note").notNull().default("heart"),
    /** Perceived odour strength 1-10; drives the impact-weighted pyramid. */
    impact: integer("impact").notNull().default(5),
    /** Substantivity on a blotter, hours. */
    tenacity: doublePrecision("tenacity").notNull().default(24),
    /** Standard working dilution, percent of neat material. */
    dilution: doublePrecision("dilution").notNull().default(10),
    solvent: text("solvent"),
    /**
     * Every strength this material is kept at, as percentages.
     *
     * A bench holds one bottle of a material and several dilutions of it, not
     * several materials. Keeping the strengths here means a formula can dose
     * "the 10%" without the library growing a near-duplicate entry for each
     * solution, and a strength made up at the bench is recorded against the
     * material it belongs to.
     */
    dilutions: jsonb("dilutions").$type<number[]>().notNull().default(sql`'[]'::jsonb`),
    /** IFRA cat.4 limit as percent of finished product. Null = unrestricted. */
    ifraLimit: doublePrecision("ifra_limit"),
    /** Denormalised name of the preferred offer, kept for tables and search. */
    supplier: text("supplier"),
    /** Every place this can be bought. */
    suppliers: jsonb("suppliers").$type<SupplierOffer[]>().notNull().default(sql`'[]'::jsonb`),
    /** Effective cost basis — mirrors the preferred offer's price. */
    pricePerG: doublePrecision("price_per_g").notNull().default(0),
    /** Stock on hand of neat material, grams. */
    stockG: doublePrecision("stock_g").notNull().default(0),
    /** Reorder threshold, grams. */
    reorderG: doublePrecision("reorder_g").notNull().default(0),
    descriptors: jsonb("descriptors").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** Free-form tags, distinct from odour descriptors. */
    tags: jsonb("tags").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** Long-form description of the material. */
    description: text("description"),
    /** Country or region it comes from, e.g. "Haiti". */
    origin: text("origin"),
    /**
     * Who makes the material — Firmenich, Givaudan, Symrise, a distiller. Not
     * the supplier: the same maker's Iso E Super is resold by several shops,
     * and it is the maker that tells you whether two bottles are the same
     * thing.
     */
    maker: text("maker"),
    /** Colour and appearance, e.g. "dark amber viscous liquid". */
    colour: text("colour"),
    /** What it dissolves in, e.g. "ethanol, DPG; not water". */
    solubility: text("solubility"),
    /** How to use it at the bench. */
    usageNotes: text("usage_notes"),
    /** Safety and regulatory remarks beyond the numeric IFRA limit. */
    safetyNotes: text("safety_notes"),
    /** Key of the chosen fragrance-pyramid icon. */
    pyramidIcon: text("pyramid_icon"),
    /** Currency the price was entered in, before normalising to AED. */
    priceCurrency: text("price_currency"),
    /** The figure as entered, before conversion. */
    priceOriginal: doublePrecision("price_original"),
    /** Where the bottle physically lives — "Organ tier 2, right", "Fridge A". */
    organLocation: text("organ_location"),
    /** The supplier's batch number, so a bad lot can be traced to its bottles. */
    lotNumber: text("lot_number"),
    /**
     * When this bottle should be retested or discarded, as YYYY-MM-DD. Dates
     * here are strings like the rest of the bench: they are calendar days, not
     * instants, and a timezone would only misplace them.
     */
    expiryDate: text("expiry_date"),
    /** Not written or read any more: lib/lastUsed works it out from the batches. */
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    /**
     * False for a material you want but have never bought. It stays in the
     * library so formulas can reference it and it can be ordered, but it is
     * not counted as part of the palette you actually own.
     */
    owned: boolean("owned").notNull().default(true),
    notes: text("notes"),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ingredients_name_idx").on(t.name),
    index("ingredients_family_idx").on(t.family),
    index("ingredients_note_idx").on(t.note),
  ],
);

export const accords = pgTable("accords", {
  id: text("id").primaryKey(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  name: text("name").notNull(),
  family: text("family").notNull().default("woody"),
  classification: text("classification").default("Original"),
  status: text("status").notNull().default("concept"),
  version: integer("version").notNull().default(1),
  parentId: text("parent_id"),
  description: text("description"),
  sourceName: text("source_name"),
  sourceUrl: text("source_url"),
  components: jsonb("components").$type<Component[]>().notNull().default(sql`'[]'::jsonb`),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});


export const formulas = pgTable(
  "formulas",
  {
    id: text("id").primaryKey(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    name: text("name").notNull(),
    code: text("code"),
    version: integer("version").notNull().default(1),
    /** Formula this was branched from, for version lineage. */
    parentId: text("parent_id"),
    /** concept | trial | refining | approved | archived */
    status: text("status").notNull().default("concept"),
    /** Original | Bought | Public | Study | Availability check */
    description: text("description"),
    classification: text("classification").notNull().default("Original"),
    /** Target compound concentration in the finished product, percent. */
    concentration: doublePrecision("concentration").notNull().default(20),
    components: jsonb("components").$type<Component[]>().notNull().default(sql`'[]'::jsonb`),
    brief: text("brief"),
    sourceName: text("source_name"),
    sourceUrl: text("source_url"),
    /**
     * A reference image for the brief — a mood shot, a label sketch, a photo
     * of the bottle. Held inline as a downscaled data URL: a handful of
     * formulas want one picture each, and object storage for that would be a
     * service to provision, a token to rotate and a thing to go wrong.
     */
    imageUrl: text("image_url"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("formulas_status_idx").on(t.status)],
);

export const evaluations = pgTable(
  "evaluations",
  {
    id: text("id").primaryKey(),
    formulaId: text("formula_id")
      .notNull()
      .references(() => formulas.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    /** Hours after application. */
    timepoint: doublePrecision("timepoint").notNull().default(0),
    /** blotter | skin | fabric */
    substrate: text("substrate").notNull().default("blotter"),
    rating: integer("rating").notNull().default(5),
    impression: text("impression").notNull().default(""),
    /** Corrective intent, e.g. "drop vetiver 2 parts". */
    action: text("action"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("evaluations_formula_idx").on(t.formulaId)],
);

export const accordEvaluations = pgTable(
  "accord_evaluations",
  {
    id: text("id").primaryKey(),
    accordId: text("accord_id")
      .notNull()
      .references(() => accords.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    timepoint: doublePrecision("timepoint").notNull().default(0),
    substrate: text("substrate").notNull().default("blotter"),
    rating: integer("rating").notNull().default(5),
    impression: text("impression").notNull().default(""),
    action: text("action"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("accord_evaluations_accord_idx").on(t.accordId)],
);

export const batches = pgTable(
  "batches",
  {
    id: text("id").primaryKey(),
    formulaId: text("formula_id")
      .notNull()
      .references(() => formulas.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    date: text("date").notNull(),
    /** Finished product volume per unit, millilitres. */
    volumeMl: doublePrecision("volume_ml").notNull().default(50),
    concentration: doublePrecision("concentration").notNull().default(20),
    /** Finished product density, g/ml. Alcohol-based sits near 0.87. */
    density: doublePrecision("density").notNull().default(0.87),
    /** Bottle, cap, label and carton, per unit, in AED. */
    packagingCost: doublePrecision("packaging_cost").notNull().default(0),
    units: integer("units").notNull().default(1),
    /** Neat grams used per material; `takenG` is what stock gave, less when it ran out. Older batches lack it.
     * `dilution` marks what came from a diluted bottle, still in neat grams. */
    deductions: jsonb("deductions")
      .$type<{ ingredientId: string; grams: number; takenG?: number; dilution?: number; cost?: number }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    /** The recipe and prices on the day. A batch from before they were kept has none, and its cost is an estimate. */
    made: jsonb("made").$type<BatchRecord>(),
    /** The day it was marked done, as YYYY-MM-DD. Until then the dashboard reminds of it. */
    doneOn: text("done_on"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("batches_formula_idx").on(t.formulaId)],
);

/** A bottle of made-up solution: one for each material and strength. Its id is both, from bottleId(). */
export const dilutionBottles = pgTable(
  "dilution_bottles",
  {
    id: text("id").primaryKey(),
    ingredientId: text("ingredient_id")
      .notNull()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    percent: doublePrecision("percent").notNull(),
    /** Grams of solution left. */
    stockG: doublePrecision("stock_g").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("dilution_bottles_ingredient_idx").on(t.ingredientId)],
);

export const stockTransactions = pgTable(
  "stock_transactions",
  {
    id: text("id").primaryKey(),
    ingredientId: text("ingredient_id")
      .notNull()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    /** Set when the grams are of a diluted bottle at this percent, not of the neat material. */
    dilution: doublePrecision("dilution"),
    /** batch_draw | bottling_draw | dilution | manual_adjust | delivery | correction | reversal */
    type: text("type").notNull().default("manual_adjust"),
    deltaG: doublePrecision("delta_g").notNull(),
    balanceAfterG: doublePrecision("balance_after_g").notNull(),
    refType: text("ref_type"),
    refId: text("ref_id"),
    note: text("note"),
    /** What came with a delivery. Those from before this was kept have none. */
    delivery: jsonb("delivery").$type<DeliveryRecord>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("stock_transactions_ingredient_idx").on(t.ingredientId),
    index("stock_transactions_created_idx").on(t.createdAt),
  ],
);

/** The shopping list, shared by everyone on the bench: see lib/shoppingList. The id is the material's, formula's or accord's. */
export const shoppingLines = pgTable("shopping_lines", {
  id: text("id").primaryKey(),
  /** formula | accord | material, while it is in the batch plan. */
  planType: text("plan_type").$type<"formula" | "accord" | "material">(),
  planG: doublePrecision("plan_g"),
  ordered: boolean("ordered").notNull().default(false),
  /** YYYY-MM-DD. */
  orderedOn: text("ordered_on"),
  orderedG: doublePrecision("ordered_g"),
  orderedFrom: text("ordered_from"),
  supplier: text("supplier"),
  skipped: boolean("skipped").notNull().default(false),
  removed: boolean("removed").notNull().default(false),
  /** The named batch it is bought in. One at a time, so nothing is bought twice. */
  batch: text("batch"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Files attached to a formula or a material — SDS, certificates, lab notes. */
export const attachments = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(),
    /** Polymorphic parent: 'formula' or 'ingredient'. */
    parentType: text("parent_type").notNull().default("formula"),
    parentId: text("parent_id").notNull(),
    fileName: text("file_name").notNull(),
    /** MIME type, e.g. 'application/pdf'. */
    fileType: text("file_type").notNull(),
    /** File size in bytes. */
    fileSize: integer("file_size").notNull(),
    /** Object storage key (or internal reference). */
    storageKey: text("storage_key").notNull(),
    /** Data URL payload for document contents. */
    dataUrl: text("data_url"),
    /** Optional user-facing label, e.g. 'Certificate of Analysis'. */
    label: text("label"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("attachments_parent_idx").on(t.parentType, t.parentId),
  ],
);

/**
 * A subscribed source. Only pull-based formats are supported: RSS, Atom and
 * YouTube's per-channel feed. Instagram has no public feed for accounts you do
 * not own, so it cannot be subscribed to here.
 */
export const feeds = pgTable(
  "feeds",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    /** The feed document URL, not the site's homepage. */
    url: text("url").notNull(),
    /** rss | youtube — only affects how the entry is labelled and iconed. */
    kind: text("kind").notNull().default("rss"),
    /** Free-form grouping, e.g. "suppliers", "journals", "channels". */
    category: text("category").notNull().default("general"),
    enabled: boolean("enabled").notNull().default(true),
    /** Last successful poll, and the last error if the most recent one failed. */
    lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("feeds_enabled_idx").on(t.enabled)],
);

/** Cached entries, so the bench never waits on a remote server. */
export const feedItems = pgTable(
  "feed_items",
  {
    /** Stable hash of the feed id and the entry's guid or link. */
    id: text("id").primaryKey(),
    feedId: text("feed_id")
      .notNull()
      .references(() => feeds.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    link: text("link").notNull(),
    author: text("author"),
    summary: text("summary"),
    /** Thumbnail where the feed supplies one. */
    image: text("image"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("feed_items_published_idx").on(t.publishedAt)],
);

/** Cached conversion rates, one row per currency, expressed per 1 unit in AED. */
export const fxRates = pgTable("fx_rates", {
  /** ISO 4217 code, e.g. GBP. */
  code: text("code").primaryKey(),
  /** How many AED one unit of this currency buys. */
  aedPerUnit: doublePrecision("aed_per_unit").notNull(),
  /** True when a person set this by hand and it should not be overwritten. */
  manual: boolean("manual").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  id: text("id").primaryKey().default("settings"),
  alcoholPricePerG: doublePrecision("alcohol_price_per_g").notNull().default(0.012),
  macerationDays: integer("maceration_days").notNull().default(28),
  maturationDays: integer("maturation_days").notNull().default(14),
  lotPrefix: text("lot_prefix").notNull().default("LOT-"),
  lotNextNumber: integer("lot_next_number").notNull().default(1000),
  /** The form of automatic batch codes: DD, MM, YY and YYYY become the date, #### the number of that day. See lib/batchCode.ts. */
  productionCode: text("production_code").notNull().default("PRO-YYYYMMDD-####"),
  oilCode: text("oil_code").notNull().default("OIL-YYYYMMDD-####"),
  /** What batch labels print on: a4-21 | roll-62x29. Read through labelFormat(). */
  labelFormat: text("label_format").notNull().default("a4-21"),
  /** Brand font and logo (brand_assets ids) used on printed tables and labels. */
  printFontId: text("print_font_id"),
  printLogoId: text("print_logo_id"),
  tableRowsPerPage: integer("table_rows_per_page").notNull().default(25),
  benchRowsPerPage: integer("bench_rows_per_page").notNull().default(25),
  /** The two dashboard tables are sized separately; a palette is longer than a list of formulas. */
  benchMaterialRows: integer("bench_material_rows").notNull().default(25),
  benchCompositionRows: integer("bench_composition_rows").notNull().default(25),
  /** Which materials the lists open on: all | instock | low | out | wishlist. */
  materialsDefaultView: text("materials_default_view").notNull().default("all"),

  // Atelier & Bench Defaults
  houseName: text("house_name").notNull().default("Maison Rivera Perfumery"),
  balancePrecision: text("balance_precision").notNull().default("0.001"),
  defaultTrialBatchSize: doublePrecision("default_trial_batch_size").notNull().default(20),
  defaultCarrierSolvent: text("default_carrier_solvent").notNull().default("Ethanol 96° (SDA 40-B)"),

  // Safety, IFRA & Inventory
  ifraAmendment: text("ifra_amendment").notNull().default("51"),
  ifraDefaultCategory: text("ifra_default_category").notNull().default("Category 4 (Fine Fragrance Hydroalcoholic)"),
  allergenThreshold: doublePrecision("allergen_threshold").notNull().default(0.001),
  retestAlertIntervalDays: integer("retest_alert_interval_days").notNull().default(180),
  lowStockThresholdGrams: doublePrecision("low_stock_threshold_grams").notNull().default(15),

  // Display & Ergonomics
  benchDisplayMode: text("bench_display_mode").notNull().default("standard"),
  odorPaletteScheme: text("odor_palette_scheme").notNull().default("classic"),
  
  // Inspired Oils & Commercial Costing
  defaultTargetVolume: integer("default_target_volume").notNull().default(100),
  defaultConcentratePercent: doublePrecision("default_concentrate_percent").notNull().default(20),
  defaultBottleCost: doublePrecision("default_bottle_cost").notNull().default(5),
  defaultBoxCost: doublePrecision("default_box_cost").notNull().default(2),
  defaultLaborCost: doublePrecision("default_labor_cost").notNull().default(1),
  defaultOverheadPercent: doublePrecision("default_overhead_percent").notNull().default(5),
  defaultTargetMargin: doublePrecision("default_target_margin").notNull().default(50),
  defaultAdditives: text("default_additives").notNull().default("[]"),

  aiModel: text("ai_model").notNull().default("gemini-3.8-flash"),
  googleApiKey: text("google_api_key").notNull().default(""),
  openaiApiKey: text("openai_api_key").notNull().default(""),
  anthropicApiKey: text("anthropic_api_key").notNull().default(""),
  /** Suppliers added in Settings, as JSON. See lib/suppliers.ts. */
  supplierShops: text("supplier_shops").notNull().default("[]"),
  /** Names added or kept in Settings for makers, origins, types and families, as JSON. See lib/materialLists.ts. */
  materialLists: text("material_lists").notNull().default("{}"),
  /** Which sources a material lookup uses, and in what order, as JSON. See lib/lookupSettings.ts. */
  lookupOrder: text("lookup_order").notNull().default("{}"),
  customFixatives: text("custom_fixatives").notNull().default("Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505"),
  
  /* Profile & Account */
  profileName: text("profile_name").notNull().default(""),
  profileEmail: text("profile_email").notNull().default(""),
  profilePhone: text("profile_phone").notNull().default(""),
  profileAvatar: text("profile_avatar").notNull().default(""),
  profileLanguage: text("profile_language").notNull().default("en"),
  profileTimezone: text("profile_timezone").notNull().default("Asia/Dubai"),
});

/** What a page sends back with a save, so an older copy cannot replace a newer one: see lib/recordVersion. */
type Versioned = { rev?: string };
export type Ingredient = typeof ingredients.$inferSelect & Versioned;
/**
 * People who can sign in. Everyone works on the same bench, so no formula,
 * batch or material refers to a user; what each person may see and do on it is
 * in their permissions.
 *
 * Only the first account, the owner's, can be registered; everybody else joins
 * by invitation (accountLinks). The partial unique index below is what keeps
 * it to one owner under concurrency — two sign-ups racing for an empty table
 * cannot both succeed.
 */
export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    /** Lower-cased before it is stored, so sign-in is not case sensitive. */
    email: text("email").notNull().unique(),
    name: text("name").notNull().default(""),
    /** scrypt, with its own salt and cost parameters — see lib/password. */
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("owner"),
    /** Bumped when the password changes, which ends every session issued before. */
    sessionVersion: integer("session_version").notNull().default(1),
    /** Consecutive wrong passwords, and the pause they earn. */
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Sealed by lib/totp. Set once setup starts; two-step counts only from totpEnabledAt. */
    totpSecret: text("totp_secret"),
    totpEnabledAt: timestamp("totp_enabled_at", { withTimezone: true }),
    /** The last 30-second step a code was accepted for, so no code works twice. */
    totpLastStep: bigint("totp_last_step", { mode: "number" }).notNull().default(0),
    /** One bit for each recovery code already used. */
    recoveryUsed: integer("recovery_used").notNull().default(0),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    /** JSON, module to level. Not read for the owner, who may do everything. */
    permissions: text("permissions").notNull().default("{}"),
    /** Always treated as true for the owner. */
    twoStepRequired: boolean("two_step_required").notNull().default(true),
  },
  (t) => [uniqueIndex("users_one_owner_idx").on(t.role).where(sql`${t.role} = 'owner'`)],
);

/** One-time links the superadmin hands out: an invitation, or a new password. */
export const accountLinks = pgTable("account_links", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(),
  email: text("email").notNull(),
  /** SHA-256 of the token. The token itself is only ever in the link. */
  tokenHash: text("token_hash").notNull().unique("account_links_token_hash_key"),
  /** What an invited person starts with. A reset link leaves both alone. */
  permissions: text("permissions").notNull().default("{}"),
  twoStepRequired: boolean("two_step_required").notNull().default(true),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
});

export type User = typeof users.$inferSelect;
export type NewIngredient = typeof ingredients.$inferInsert;
export type Accord = typeof accords.$inferSelect & Versioned;
export type Formula = typeof formulas.$inferSelect & Versioned;
/** A formula as lists carry it: everything but its picture. */
export type FormulaSummary = Omit<Formula, "imageUrl">;
export type Evaluation = typeof evaluations.$inferSelect;
export type AccordEvaluation = typeof accordEvaluations.$inferSelect;
export type Batch = typeof batches.$inferSelect & Versioned;
export type Settings = typeof settings.$inferSelect;
export type Feed = typeof feeds.$inferSelect;
export type FxRate = typeof fxRates.$inferSelect;
export type FeedItem = typeof feedItems.$inferSelect;
export type StockTransaction = typeof stockTransactions.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
export type NewAttachment = typeof attachments.$inferInsert;


export const inspiredOils = pgTable("inspired_oils", {
  id: text("id").primaryKey(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  name: text("name").notNull(),
  /** The owner's own label for this oil, alongside the name it was bought or made under. */
  internalName: text("internal_name"),
  description: text("description"),
  supplier: text("supplier"),
  /** The Type formula that recreates this oil. No foreign key: deleting the formula never blocks or cascades; recreationOf() hides it. */
  formulaId: text("formula_id"),
  quantity: doublePrecision("quantity").notNull().default(0), // Total volume/weight purchased
  /** Cumulative millilitres consumed by recorded bottling runs. Kept separate so price / quantity never shifts. */
  usedQuantity: doublePrecision("used_quantity").notNull().default(0),
  /** Weighed on the bench and not bottled yet. Any other batch oil already went into the bottles its batch made. */
  concentrateOnly: boolean("concentrate_only").notNull().default(false),
  price: doublePrecision("price").notNull().default(0), // Total price paid
  date: timestamp("date", { withTimezone: true }).notNull().defaultNow(),
  
  // Costing settings saved for this oil
  targetVolume: doublePrecision("target_volume").notNull().default(50), // ml
  concentratePercent: doublePrecision("concentrate_percent").notNull().default(30),
  bottleCost: doublePrecision("bottle_cost").notNull().default(2.5),
  boxCost: doublePrecision("box_cost").notNull().default(1.25),
  laborCost: doublePrecision("labor_cost").notNull().default(0.85),
  overheadPercent: doublePrecision("overhead_percent").notNull().default(12),
  targetMargin: doublePrecision("target_margin").notNull().default(70),
  
  // Array of additive references (id to ingredients table, plus dosing %)
  additives: jsonb("additives").$type<{ ingredientId: string; percentage: number }[]>().notNull().default(sql`'[]'::jsonb`),
  
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Recorded bottling runs for inspired oils, with exact stock taken so deleting/undoing reverses honestly. */
export const inspiredOilRuns = pgTable(
  "inspired_oil_runs",
  {
    id: text("id").primaryKey(),
    inspiredOilId: text("inspired_oil_id")
      .notNull()
      .references(() => inspiredOils.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    date: text("date").notNull(),
    units: integer("units").notNull().default(1),
    volumeMl: doublePrecision("volume_ml").notNull().default(50),
    concentratePercent: doublePrecision("concentrate_percent").notNull().default(30),
    oilUsedMl: doublePrecision("oil_used_ml").notNull().default(0),
    /** What the oil's remaining stock actually gave (less than oilUsedMl if it ran dry). */
    takenOilMl: doublePrecision("taken_oil_ml").notNull().default(0),
    alcoholUsedMl: doublePrecision("alcohol_used_ml").notNull().default(0),
    /** Raw material additives + optional carrier alcohol drawn from `ingredients`. */
    deductions: jsonb("deductions")
      .$type<{ ingredientId: string; grams: number; takenG?: number; cost?: number }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("inspired_oil_runs_oil_idx").on(t.inspiredOilId)],
);

export type InspiredOil = typeof inspiredOils.$inferSelect;
export type InspiredOilRun = typeof inspiredOilRuns.$inferSelect;

/** Who ordered. Deleting one leaves their orders without a name. */
export const customers = pgTable("customers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Made to order: saved first, its bottles connected later. It is a sale from the day it is delivered. Dates are YYYY-MM-DD. */
export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    number: integer("number").notNull().unique(),
    date: text("date").notNull(),
    customerId: text("customer_id").references(() => customers.id, { onDelete: "set null" }),
    channel: text("channel").$type<"direct" | "instagram" | "whatsapp" | "market" | "wholesale">().notNull(),
    status: text("status").$type<"open" | "delivered" | "cancelled">().notNull().default("open"),
    deliveredOn: text("delivered_on"),
    paidOn: text("paid_on"),
    paymentMethod: text("payment_method"),
    /** The day the money went back, for one that was paid and cancelled. */
    refundedOn: text("refunded_on"),
    discountAed: doublePrecision("discount_aed").notNull().default(0),
    /** What the customer pays for delivery. */
    shippingAed: doublePrecision("shipping_aed").notNull().default(0),
    /** Always 0 until the house is registered for VAT. */
    vatAed: doublePrecision("vat_aed").notNull().default(0),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("orders_customer_idx").on(t.customerId)],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    perfumeKind: text("perfume_kind").$type<"formula" | "oil">().notNull(),
    /** No foreign key: an order keeps its line when the formula or oil goes. */
    perfumeId: text("perfume_id").notNull(),
    /** The perfume's name on the day, for the receipt. */
    label: text("label").notNull(),
    volumeMl: doublePrecision("volume_ml").notNull(),
    qty: integer("qty").notNull(),
    unitPriceAed: doublePrecision("unit_price_aed").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

/** Bottles that left a batch or a bottling run. What is left is what was made less these; it is never stored. */
export const bottleMoves = pgTable(
  "bottle_moves",
  {
    id: text("id").primaryKey(),
    lotKind: text("lot_kind").$type<"batch" | "oil_run">().notNull(),
    lotId: text("lot_id").notNull(),
    reason: text("reason").$type<"order" | "gift" | "tester" | "damaged" | "sold_before">().notNull(),
    units: integer("units").notNull(),
    orderItemId: text("order_item_id").references(() => orderItems.id, { onDelete: "cascade" }),
    /** AED for one bottle on the day it left, so a later price never changes a past profit. */
    unitCostAed: doublePrecision("unit_cost_aed").notNull(),
    /** Materials that had no price, so the cost is at least this. */
    unpriced: integer("unpriced").notNull().default(0),
    date: text("date").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bottle_moves_lot_idx").on(t.lotKind, t.lotId)],
);

/** A deleted batch or bottling run, whole, until it is restored. Its columns are spelled as in the database. */
export const deletedBottles = pgTable("deleted_bottles", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<"batch" | "oil_run">().notNull(),
  record: jsonb("record").$type<Record<string, unknown>>().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What a perfume sells for at one size. The id is from priceId(). */
export const sellingPrices = pgTable("selling_prices", {
  id: text("id").primaryKey(),
  priceAed: doublePrecision("price_aed").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What the business spent. The AED figure is of the day it was saved, so a later rate never changes it. */
export const expenses = pgTable(
  "expenses",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    category: text("category").$type<"materials" | "packaging" | "shipping_customs" | "marketing" | "equipment" | "payment_fees" | "other">().notNull(),
    vendor: text("vendor"),
    amount: doublePrecision("amount").notNull(),
    currency: text("currency").notNull().default("AED"),
    amountAed: doublePrecision("amount_aed").notNull(),
    /** Always 0 until the house is registered for VAT. */
    vatAed: doublePrecision("vat_aed").notNull().default(0),
    /** What it came from: "delivery" and its stock line. */
    refType: text("ref_type"),
    refId: text("ref_id"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("expenses_date_idx").on(t.date), index("expenses_ref_idx").on(t.refId)],
);

export type Expense = typeof expenses.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type BottleMove = typeof bottleMoves.$inferSelect;
export type DeletedBottles = typeof deletedBottles.$inferSelect;
export type SellingPrice = typeof sellingPrices.$inferSelect;

/** Saved label designs. Soft-deleted so a template used on an old print can be restored. */
export const labelTemplates = pgTable("label_templates", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  paper: jsonb("paper").notNull(),
  layout: jsonb("layout").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

/** Uploaded fonts and images, stored as data URLs and served by /api/brand/[id]. */
export const brandAssets = pgTable("brand_assets", {
  id: text("id").primaryKey(),
  /** 'font' or 'image'. */
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  dataUrl: text("data_url").notNull(),
  size: integer("size").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
