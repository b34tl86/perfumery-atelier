import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../src/db/schema";
import { BACKUP_TABLES, BACKUP_VERSION, PHOTO_FILE_BYTES, buildBackup, parseBackup, photosIn, planRestore, restoreStatements, splitPhotos, toDbRow } from "../src/lib/backup";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
const at = new Date("2026-10-12T10:00:00.000Z");
const formula = (id: string, over: Record<string, unknown> = {}) => ({
  id, name: `Formula ${id}`, code: null, sourceName: "Reddit", imageUrl: "data:image/png;base64,AAAA",
  components: [{ kind: "ingredient", refId: "i1", parts: 3, dilution: 100 }], deletedAt: null, updatedAt: at, ...over,
});
const current = () => ({
  ingredients: [{ id: "i1", name: "Iso E Super", stockG: 12.5, updatedAt: at }],
  formulas: [formula("f1"), formula("f2")],
  settings: [{ id: "settings", houseName: "Atelier", googleApiKey: "secret-g", openaiApiKey: "secret-o" }],
  attachments: [{ id: "a1", parentType: "formula", parentId: "f1", fileName: "sds.pdf", dataUrl: "data:application/pdf;base64,BBBB", createdAt: at }],
});
const roundTrip = (rows: Record<string, Record<string, unknown>[]>, includeFiles = true) => {
  const parsed = parseBackup(JSON.stringify(buildBackup(rows, { now: at, includeFiles })));
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.error);
  return parsed.backup;
};

test("every table of bench data is in a backup, and sign-in accounts are not", () => {
  const names = BACKUP_TABLES.map((t) => t.name);
  for (const n of ["ingredients", "accords", "formulas", "batches", "evaluations", "accordEvaluations", "inspiredOils", "stockTransactions", "attachments", "feeds", "feedItems", "fxRates", "settings"]) {
    assert.ok(names.includes(n), `${n} is backed up`);
  }
  assert.ok(!names.includes("users"), "accounts and password hashes stay out of the file");
  assert.ok(!names.includes("accountLinks"), "so do invitations and reset links");
  // A table added to the schema later must be put in the backup or left out on purpose.
  const inSchema = [...read("db", "schema.ts").matchAll(/export const (\w+) = pgTable\(/g)].map((m) => m[1]).sort();
  assert.deepEqual(inSchema, [...names, "users", "accountLinks"].sort());
  // A row can only be written after the row it points at.
  const before = (a: string, b: string) => names.indexOf(a) < names.indexOf(b);
  assert.ok(before("formulas", "evaluations") && before("formulas", "batches") && before("accords", "accordEvaluations"));
  assert.ok(before("ingredients", "stockTransactions") && before("feeds", "feedItems"));
  assert.ok(before("inspiredOils", "inspiredOilRuns"), "a run points at its oil");
  assert.ok(before("customers", "orders") && before("orders", "orderItems") && before("orderItems", "bottleMoves"), "an order points at its customer, and bottles at their line");
});

test("a backup carries no keys that could unlock anything", () => {
  const text = JSON.stringify(buildBackup(current(), { now: at, includeFiles: true }));
  assert.ok(!text.includes("secret-g") && !text.includes("secret-o"), "the AI keys are left out");
  assert.ok(text.includes('"houseName":"Atelier"'), "the rest of the settings are kept");
});

test("a backup can leave file contents out, and says whether it did", () => {
  const full = buildBackup(current(), { now: at, includeFiles: true });
  assert.equal(full.includesFiles, true);
  assert.equal(full.tables.formulas[0].imageUrl, "data:image/png;base64,AAAA");
  const slim = buildBackup(current(), { now: at, includeFiles: false });
  assert.equal(slim.includesFiles, false);
  assert.ok(!JSON.stringify(slim).includes("base64"), "no picture or document contents");
  assert.equal(slim.tables.attachments[0].fileName, "sds.pdf", "documents are still listed");
});

test("a file that is not a backup of this app, or is from a newer version, is refused", () => {
  assert.equal(parseBackup("not json").ok, false);
  assert.equal(parseBackup("[]").ok, false);
  assert.equal(parseBackup(JSON.stringify({ format: "something-else", version: 1, tables: {} })).ok, false);
  const good = buildBackup(current(), { now: at, includeFiles: true });
  const newer = parseBackup(JSON.stringify({ ...good, version: BACKUP_VERSION + 1 }));
  assert.ok(!newer.ok && /newer/.test(newer.error));
  assert.equal(parseBackup(JSON.stringify({ ...good, tables: { formulas: "oops" } })).ok, false);
  assert.equal(parseBackup(JSON.stringify({ ...good, tables: { formulas: [{ name: "no id" }] } })).ok, false);
  assert.equal(parseBackup(JSON.stringify({ ...good, createdAt: "yesterday" })).ok, false);
});

test("restoring a backup onto the same data changes nothing", () => {
  const plan = planRestore(roundTrip(current()), current());
  assert.equal(plan.total, 0);
  for (const t of plan.tables) assert.deepEqual([t.add, t.change], [0, 0], t.name);
  assert.equal(plan.tables.find((t) => t.name === "formulas")!.same, 2);
});

test("a restore puts back what is missing and what was changed, and counts each", () => {
  const backup = roundTrip(current());
  const now = current();
  now.formulas = [formula("f1", { sourceName: null }), formula("f3")]; // f1 lost its source, f2 is gone, f3 is new
  const plan = planRestore(backup, now);
  const f = plan.tables.find((t) => t.name === "formulas")!;
  assert.deepEqual([f.add, f.change, f.same], [1, 1, 0]);
  assert.deepEqual(plan.writes.formulas.map((r) => r.id).sort(), ["f1", "f2"]);
  assert.equal(plan.writes.formulas.find((r) => r.id === "f1")!.sourceName, "Reddit");
  assert.ok(!plan.writes.formulas.some((r) => r.id === "f3"), "what was added after the backup is never touched");
  assert.equal(plan.total, 2);
});

test("a restore never writes the AI keys, even from a file that has them", () => {
  const backup = roundTrip(current());
  backup.tables.settings[0].googleApiKey = "planted";
  backup.tables.settings[0].houseName = "Changed";
  const plan = planRestore(backup, current());
  assert.equal(plan.writes.settings.length, 1);
  assert.ok(!("googleApiKey" in plan.writes.settings[0]) && !("openaiApiKey" in plan.writes.settings[0]));
});

test("a backup without file contents does not blank the pictures and documents that are there", () => {
  const plan = planRestore(roundTrip(current(), false), current());
  assert.equal(plan.total, 0, "missing file contents are not a change");
  const now = current();
  now.formulas[0] = formula("f1", { sourceName: null });
  const fix = planRestore(roundTrip(current(), false), now);
  assert.ok(!("imageUrl" in fix.writes.formulas[0]), "the picture column is left alone");
});

test("a backup without files leaves brand asset contents out; a restore skips new assets and updates the rest without them", () => {
  const asset = (id: string, over: Record<string, unknown> = {}) => ({ id, kind: "font", name: `Font ${id}`, mime: "font/ttf", dataUrl: "data:font/ttf;base64,CCCC", size: 3, createdAt: at, ...over });
  const slim = roundTrip({ brandAssets: [asset("b1"), asset("b2", { name: "Renamed" })] }, false);
  assert.equal(slim.tables.brandAssets[0].dataUrl, null, "fonts and logos are file contents too");
  const plan = planRestore(slim, { brandAssets: [asset("b2")] });
  const b = plan.tables.find((t) => t.name === "brandAssets")!;
  assert.deepEqual([b.add, b.change, b.same, b.skip], [0, 1, 0, 1], "the new asset can't be added without its file");
  assert.deepEqual(plan.writes.brandAssets.map((r) => r.id), ["b2"]);
  assert.ok(!("dataUrl" in plan.writes.brandAssets[0]), "the existing asset keeps its file");
  assert.equal(plan.total, 1);
  const full = planRestore(roundTrip({ brandAssets: [asset("b1")] }), {});
  assert.deepEqual(full.tables.find((t) => t.name === "brandAssets")!.add, 1, "a backup with files adds it");
  assert.equal(full.tables.find((t) => t.name === "brandAssets")!.skip, 0);
  assert.ok(read("components", "BackupPanel.tsx").includes("t.skip"), "the restore summary says what was skipped");
});

test("columns this version does not know are dropped, and tables it does not know are ignored", () => {
  const backup = roundTrip(current());
  (backup.tables.formulas[0] as Record<string, unknown>).madeUpColumn = "x";
  (backup.tables as Record<string, unknown>).madeUpTable = [{ id: "z" }];
  backup.tables.formulas[0].sourceName = "Edited";
  const plan = planRestore(backup, current());
  assert.ok(!("madeUpColumn" in plan.writes.formulas[0]));
  assert.ok(!("madeUpTable" in plan.writes));
});

test("dates come back as dates and everything else as it was", () => {
  const row = toDbRow("formulas", { id: "f1", name: "A", updatedAt: "2026-10-12T10:00:00.000Z", deletedAt: null, components: [{ parts: 3 }] });
  assert.ok(row.updatedAt instanceof Date && (row.updatedAt as Date).toISOString() === "2026-10-12T10:00:00.000Z");
  assert.equal(row.deletedAt, null);
  assert.deepEqual(row.components, [{ parts: 3 }]);
});

test("the actions are for someone signed in, and a restore needs the word typed", () => {
  const actions = read("app", "actions", "backup.ts");
  for (const fn of ["createBackup", "listPhotoFiles", "createPhotoBackup", "previewRestore", "applyRestore"]) {
    const from = actions.indexOf(`export async function ${fn}(`);
    assert.ok(from >= 0 && actions.slice(from, from + 300).includes("await requireOwner();"), `${fn} is for the superadmin`);
  }
  assert.ok(/confirm !== RESTORE_WORD/.test(actions), "applyRestore refuses without the typed word");
  const store = read("lib", "backupStore.ts");
  assert.ok(store.includes(".batch("), "a restore is written as one all-or-nothing batch");
  assert.ok(!/\.delete\(/.test(store) && !/\.delete\(/.test(actions) && !/\.delete\(/.test(read("lib", "backup.ts")), "a restore never deletes");
});

test("the settings page offers it, and the restore button waits for the word", () => {
  assert.ok(read("components", "SettingsClient.tsx").includes("<BackupPanel />"));
  const panel = read("components", "BackupPanel.tsx");
  assert.ok(panel.includes('typed.trim() !== "RESTORE"'), "the button is off until the word is typed");
  const restore = panel.slice(panel.indexOf("async function onRestore"), panel.indexOf("const touched"));
  assert.ok(restore.indexOf("download(true)") < restore.indexOf("applyRestore("), "the bench is saved before anything is written");
  const guard = restore.indexOf("if (!saved) {");
  assert.ok(guard >= 0 && restore.slice(guard, restore.indexOf("applyRestore(")).includes("return;"), "and no restore happens if that save failed");
});

test("a row restored without a column the table requires is updated in place, never inserted", () => {
  // Postgres checks NOT NULL on an upsert's proposed row before the conflict, so an upsert would fail here.
  const db = drizzle(neon("postgresql://nobody:nothing@localhost/none"), { schema });
  const { statements, rows } = restoreStatements(db, {
    brandAssets: [
      { id: "b2", kind: "font", name: "Renamed", mime: "font/ttf", size: 3 },
      { id: "b3", kind: "font", name: "Whole", mime: "font/ttf", size: 3, dataUrl: "data:font/ttf;base64,CCCC" },
    ],
  });
  assert.equal(rows, 2);
  const [b2, b3] = ["b2", "b3"].map((id) => statements.map((st) => st.toSQL()).find((q) => q.params.includes(id))!);
  assert.match(b2.sql, /^update "brand_assets" set .* where "brand_assets"\."id" = \$\d+$/);
  assert.ok(!b2.sql.includes("data_url") && b2.sql.includes('"name" = $'), "only the carried columns are set");
  assert.match(b3.sql, /^insert into "brand_assets"/);
});

test("the statements a restore sends only add rows or set the plan's columns on an existing row", () => {
  // Never connects: the statements are only rendered.
  const db = drizzle(neon("postgresql://nobody:nothing@localhost/none"), { schema });
  const many = Array.from({ length: 120 }, (_, k) => ({ id: `i${k}`, name: `Material ${k}`, updatedAt: "2026-10-12T10:00:00.000Z" }));
  const { statements, rows } = restoreStatements(db, {
    ingredients: many,
    formulas: [{ id: "f1", name: "A", sourceName: "Reddit" }, { id: "f2", name: "B", sourceName: null, code: "X1" }],
    fxRates: [{ code: "USD", aedPerUnit: 3.67 }],
  });
  assert.equal(rows, 123);
  const rendered = statements.map((s) => s.toSQL());
  assert.equal(rendered.filter((q) => q.sql.includes('"ingredients"')).length, 3, "120 rows go in three statements of at most 50");
  assert.equal(rendered.filter((q) => q.sql.includes('"formulas"')).length, 2, "rows with different columns are not mixed");
  for (const q of rendered) {
    assert.ok(/^insert into /.test(q.sql), q.sql.slice(0, 60));
    assert.ok(!/\b(delete from|truncate|drop table|update)\s/i.test(q.sql.replace(/do update set/g, "")), "nothing but inserts");
  }
  const f1 = rendered.find((q) => q.params.includes("f1"))!;
  assert.ok(/on conflict \("id"\) do update set/.test(f1.sql));
  assert.ok(f1.sql.includes('"source_name" = excluded."source_name"') && f1.sql.includes('"name" = excluded."name"'));
  assert.ok(!f1.sql.includes('"image_url" = excluded'), "a column the plan did not carry is not set");
  assert.ok(!/"id" = excluded/.test(f1.sql), "the identifier is matched, not rewritten");
  const fx = rendered.find((q) => q.sql.includes('"fx_rates"'))!;
  assert.ok(/on conflict \("code"\) do update set/.test(fx.sql));
  const ing = rendered.find((q) => q.sql.includes('"ingredients"'))!;
  assert.ok(ing.params.some((p) => p instanceof Date || p === "2026-10-12T10:00:00.000Z"), "dates are sent as dates");
});

test("photos are split into files that fit, with every photo in exactly one", () => {
  const photos = Array.from({ length: 200 }, (_, k) => ({ id: `photo-${k}`, size: 20_000 + (k % 7) * 90_000 }));
  const files = splitPhotos(photos);
  assert.ok(files.length > 1);
  assert.deepEqual(files.flat(), photos.map((p) => p.id), "none lost, none twice");
  const size = new Map(photos.map((p) => [p.id, p.size]));
  for (const file of files) assert.ok(file.reduce((sum, id) => sum + size.get(id)!, 0) <= PHOTO_FILE_BYTES);
  assert.deepEqual(splitPhotos([]), []);
  assert.deepEqual(splitPhotos([{ id: "photo-big", size: PHOTO_FILE_BYTES * 2 }]), [["photo-big"]], "no empty file before a big one");
});

test("a full photo file fits in a download and in an upload", () => {
  // Random bytes, because a photo does not compress.
  const photos = Array.from({ length: 40 }, (_, k) => ({ id: `photo-${k}`, bytes: randomBytes(150_000) }));
  const [first] = splitPhotos(photos.map((p) => ({ id: p.id, size: p.bytes.length })));
  const rows = photos.filter((p) => first.includes(p.id)).map((p) => ({ id: p.id, dataUrl: `data:image/jpeg;base64,${p.bytes.toString("base64")}` }));
  const packed = gzipSync(JSON.stringify(buildBackup({ attachments: rows }, { now: at, includeFiles: true })));
  assert.ok(packed.toString("base64").length <= 4_000_000 && packed.length <= 4 * 1024 * 1024, `${packed.length} bytes`);
});

test("one photo file restores alone and touches nothing but its own photos", () => {
  const photo = (id: string, data: string) => ({ id, parentType: "ingredient", parentId: id.slice(6), fileName: "photo.jpeg", dataUrl: data, createdAt: at });
  const backup = roundTrip({ attachments: [photo("photo-i1", "old"), photo("photo-i2", "two")] });
  assert.deepEqual(photosIn(backup), { ids: ["photo-i1", "photo-i2"], only: true });
  const now = { ...current(), attachments: [...current().attachments, photo("photo-i1", "new"), photo("photo-i3", "three")] };
  const plan = planRestore(backup, now);
  assert.equal(plan.total, 2);
  assert.deepEqual(plan.writes.attachments.map((r) => [r.id, r.dataUrl]), [["photo-i1", "old"], ["photo-i2", "two"]]);
  assert.deepEqual(photosIn(roundTrip(current())), { ids: [], only: false });
  assert.deepEqual(photosIn(roundTrip({ ...current(), attachments: [photo("photo-i1", "x")] })), { ids: ["photo-i1"], only: false }, "an older backup with photos in it");
  assert.equal(photosIn(roundTrip({})).only, false);
});

test("photos a restore could replace are saved before it writes", () => {
  const panel = read("components", "BackupPanel.tsx");
  const restore = panel.slice(panel.indexOf("async function onRestore"), panel.indexOf("const touched"));
  const save = restore.indexOf("downloadPhotos(preview.photoIds)");
  assert.ok(save >= 0 && save < restore.indexOf("applyRestore("));
});
