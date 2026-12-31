import { eq, getTableColumns, sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import type { PgTable } from "drizzle-orm/pg-core";
import * as schema from "@/db/schema";

/**
 * The backup file: what goes into it, what is accepted back, and what a
 * restore would write. Nothing here touches the database, so all of it can be
 * tested; backupStore.ts does the reading and writing.
 *
 * A restore only puts back. A row missing from the app is added, a row that
 * differs from the backup is returned to the backup's version, and a row the
 * backup has never heard of is left exactly as it is. Nothing is deleted.
 */

export const BACKUP_FORMAT = "atelier-backup";
export const BACKUP_VERSION = 1;

export type Row = Record<string, unknown>;

interface BackupTable {
  /** The table's name in the schema, and its key in the file. */
  name: string;
  label: string;
  table: PgTable;
  /** The column that identifies a row. */
  key: string;
}

/**
 * Parents before children: a row can only be written once the row it points
 * at exists. Sign-in accounts are not here, so a backup file holds no
 * password hashes and a restore cannot change who may sign in.
 */
export const BACKUP_TABLES: BackupTable[] = [
  { name: "ingredients", label: "Materials", table: schema.ingredients, key: "id" },
  { name: "dilutionBottles", label: "Diluted bottles", table: schema.dilutionBottles, key: "id" },
  { name: "accords", label: "Accords", table: schema.accords, key: "id" },
  { name: "formulas", label: "Formulas", table: schema.formulas, key: "id" },
  { name: "batches", label: "Batches", table: schema.batches, key: "id" },
  { name: "evaluations", label: "Formula evaluations", table: schema.evaluations, key: "id" },
  { name: "accordEvaluations", label: "Accord evaluations", table: schema.accordEvaluations, key: "id" },
  { name: "inspiredOils", label: "Inspired oils", table: schema.inspiredOils, key: "id" },
  { name: "inspiredOilRuns", label: "Bottling runs", table: schema.inspiredOilRuns, key: "id" },
  { name: "customers", label: "Customers", table: schema.customers, key: "id" },
  { name: "orders", label: "Orders", table: schema.orders, key: "id" },
  { name: "orderItems", label: "Order lines", table: schema.orderItems, key: "id" },
  { name: "bottleMoves", label: "Bottle records", table: schema.bottleMoves, key: "id" },
  { name: "deletedBottles", label: "Deleted bottles", table: schema.deletedBottles, key: "id" },
  { name: "sellingPrices", label: "Selling prices", table: schema.sellingPrices, key: "id" },
  { name: "expenses", label: "Expenses", table: schema.expenses, key: "id" },
  { name: "stockTransactions", label: "Stock records", table: schema.stockTransactions, key: "id" },
  { name: "shoppingLines", label: "Shopping list", table: schema.shoppingLines, key: "id" },
  { name: "attachments", label: "Documents", table: schema.attachments, key: "id" },
  { name: "feeds", label: "Feeds", table: schema.feeds, key: "id" },
  { name: "feedItems", label: "Feed items", table: schema.feedItems, key: "id" },
  { name: "fxRates", label: "Exchange rates", table: schema.fxRates, key: "code" },
  { name: "settings", label: "Settings", table: schema.settings, key: "id" },
  { name: "labelTemplates", label: "Label templates", table: schema.labelTemplates, key: "id" },
  { name: "brandAssets", label: "Brand assets", table: schema.brandAssets, key: "id" },
];

/** Never written to a file and never written from one. */
const SECRET_COLUMNS: Record<string, string[]> = { settings: ["googleApiKey", "openaiApiKey", "anthropicApiKey"] };

/** Where the contents of a picture or a document are kept. */
const FILE_COLUMNS: Record<string, string[]> = { formulas: ["imageUrl"], attachments: ["dataUrl"], brandAssets: ["dataUrl"] };

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  /** False when pictures and document contents were left out to keep the file small. */
  includesFiles: boolean;
  tables: Record<string, Row[]>;
}

export function buildBackup(rows: Record<string, Row[]>, options: { now: Date; includeFiles: boolean }): Backup {
  const tables: Record<string, Row[]> = {};
  for (const { name } of BACKUP_TABLES) {
    const secret = SECRET_COLUMNS[name] ?? [];
    const files = options.includeFiles ? [] : (FILE_COLUMNS[name] ?? []);
    tables[name] = (rows[name] ?? []).map((row) => {
      const copy: Row = { ...row };
      for (const column of secret) delete copy[column];
      for (const column of files) if (column in copy) copy[column] = null;
      return copy;
    });
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: options.now.toISOString(),
    includesFiles: options.includeFiles,
    tables,
  };
}

/**
 * Material photos sit in the attachments table under this prefix. They are kept
 * out of the main backup and downloaded in files of their own, in the same
 * format, so each of those is restored like any other backup.
 */
export const PHOTO_PREFIX = "photo-";

/** Photo bytes per file: as base64 inside a hosted response this stays under 4 MB. */
export const PHOTO_FILE_BYTES = 2_700_000;

/** Which photos go in which file, in the order given. */
export function splitPhotos(photos: { id: string; size: number }[]): string[][] {
  const files: string[][] = [];
  let used = Infinity;
  for (const { id, size } of photos) {
    if (used + size > PHOTO_FILE_BYTES) {
      files.push([]);
      used = 0;
    }
    files[files.length - 1].push(id);
    used += size;
  }
  return files;
}

/** The photos a file carries, and whether it carries nothing else. */
export function photosIn(backup: Backup): { ids: string[]; only: boolean } {
  const ids = (backup.tables.attachments ?? []).map((row) => String(row.id)).filter((id) => id.startsWith(PHOTO_PREFIX));
  const rows = Object.values(backup.tables).reduce((sum, table) => sum + table.length, 0);
  return { ids, only: ids.length > 0 && ids.length === rows };
}

export type ParsedBackup = { ok: true; backup: Backup } | { ok: false; error: string };

const isRecord = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseBackup(text: string): ParsedBackup {
  const refuse = (error: string): ParsedBackup => ({ ok: false, error });
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return refuse("That file is not a backup from this app.");
  }
  if (!isRecord(data) || data.format !== BACKUP_FORMAT) return refuse("That file is not a backup from this app.");
  if (typeof data.version !== "number" || !Number.isInteger(data.version) || data.version < 1) {
    return refuse("That backup has no version this app can read.");
  }
  if (data.version > BACKUP_VERSION) {
    return refuse("That backup was made by a newer version of the app. Update the app before restoring it.");
  }
  if (typeof data.createdAt !== "string" || Number.isNaN(Date.parse(data.createdAt))) {
    return refuse("That backup does not say when it was made.");
  }
  if (typeof data.includesFiles !== "boolean" || !isRecord(data.tables)) return refuse("That backup is incomplete.");

  const tables: Record<string, Row[]> = {};
  for (const { name, label, key } of BACKUP_TABLES) {
    const rows = data.tables[name] ?? [];
    if (!Array.isArray(rows)) return refuse(`That backup is damaged: ${label} is not a list.`);
    for (const row of rows) {
      if (!isRecord(row) || typeof row[key] !== "string" || row[key] === "") {
        return refuse(`That backup is damaged: an entry in ${label} has no identifier.`);
      }
    }
    tables[name] = rows as Row[];
  }
  return {
    ok: true,
    backup: { format: BACKUP_FORMAT, version: data.version, createdAt: data.createdAt, includesFiles: data.includesFiles, tables },
  };
}

/** One spelling for a value, so a date and its text, or two orderings of an object's keys, compare equal. */
function canonical(value: unknown): string {
  return JSON.stringify(value ?? null, (_key, v) =>
    isRecord(v) && !(v instanceof Date)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
      : v,
  );
}

export interface RestorePlan {
  /** `skip`: rows missing from the app that can't be added because the file left out contents they need. */
  tables: { name: string; label: string; add: number; change: number; same: number; skip: number }[];
  /** The rows to write, by table: those to add and those to return to the backup's version. */
  writes: Record<string, Row[]>;
  total: number;
}

export function planRestore(backup: Backup, current: Record<string, Row[]>): RestorePlan {
  const plan: RestorePlan = { tables: [], writes: {}, total: 0 };
  for (const { name, label, table, key } of BACKUP_TABLES) {
    const files = backup.includesFiles ? [] : (FILE_COLUMNS[name] ?? []);
    const skipped = new Set([...(SECRET_COLUMNS[name] ?? []), ...files]);
    const all = getTableColumns(table);
    const columns = Object.keys(all).filter((c) => !skipped.has(c));
    // A row whose required file column was left out can be updated, but not added.
    const addable = !files.some((c) => all[c].notNull);
    const existing = new Map((current[name] ?? []).map((row) => [String(row[key]), row]));
    const counts = { add: 0, change: 0, same: 0, skip: 0 };
    const writes: Row[] = [];
    for (const saved of backup.tables[name] ?? []) {
      const row: Row = {};
      for (const column of columns) if (column in saved) row[column] = saved[column];
      const now = existing.get(String(saved[key]));
      if (!now && !addable) {
        counts.skip++;
      } else if (!now) {
        counts.add++;
        writes.push(row);
      } else if (Object.keys(row).some((column) => canonical(row[column]) !== canonical(now[column]))) {
        counts.change++;
        writes.push(row);
      } else {
        counts.same++;
      }
    }
    plan.tables.push({ name, label, ...counts });
    plan.writes[name] = writes;
    plan.total += writes.length;
  }
  return plan;
}

/** A row from a file, ready to be written: its dates are dates again. */
export function toDbRow(tableName: string, row: Row): Row {
  const entry = BACKUP_TABLES.find((t) => t.name === tableName);
  if (!entry) throw new Error(`Unknown table ${tableName}`);
  const columns = getTableColumns(entry.table);
  const out: Row = {};
  for (const [name, value] of Object.entries(row)) {
    const column = columns[name];
    if (!column) continue;
    out[name] = column.dataType === "date" && typeof value === "string" ? new Date(value) : value;
  }
  return out;
}

const ROWS_PER_STATEMENT = 50;

/**
 * The statements that carry out a restore plan. Each row is added, or, where
 * its identifier is already there, has the plan's columns set to the plan's
 * values; columns the plan does not mention keep what they hold. There is no
 * statement here that removes a row.
 */
export function restoreStatements(db: NeonHttpDatabase<typeof schema>, writes: Record<string, Row[]>) {
  const statements = [];
  let rows = 0;
  for (const { name, table, key } of BACKUP_TABLES) {
    const columns = getTableColumns(table);
    const required = Object.keys(columns).filter((c) => columns[c].notNull && !columns[c].hasDefault);
    // One statement names one set of columns, so rows are grouped by the columns they carry.
    const groups = new Map<string, Row[]>();
    for (const row of writes[name] ?? []) {
      const ready = toDbRow(name, row);
      // Only a row already there comes without a required column (planRestore skips new ones), and
      // Postgres checks an upsert's proposed row before the conflict: so it is updated in place.
      if (required.some((c) => !(c in ready))) {
        const { [key]: id, ...set } = ready;
        statements.push(db.update(table).set(set).where(eq(columns[key], id)));
        rows++;
        continue;
      }
      const signature = Object.keys(ready).sort().join(",");
      groups.set(signature, [...(groups.get(signature) ?? []), ready]);
    }
    for (const group of groups.values()) {
      const set = Object.fromEntries(
        Object.keys(group[0])
          .filter((column) => column !== key)
          .map((column) => [column, sql.raw(`excluded."${columns[column].name}"`)]),
      );
      for (let from = 0; from < group.length; from += ROWS_PER_STATEMENT) {
        const chunk = group.slice(from, from + ROWS_PER_STATEMENT);
        const insert = db.insert(table).values(chunk);
        statements.push(
          Object.keys(set).length > 0
            ? insert.onConflictDoUpdate({ target: columns[key], set })
            : insert.onConflictDoNothing(),
        );
        rows += chunk.length;
      }
    }
  }
  return { statements, rows };
}
