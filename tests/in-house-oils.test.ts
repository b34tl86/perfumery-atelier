import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import type { ReactElement } from "react";
import { hideNames, materialUse } from "../src/lib/deletedItems";
import { oilBatch, oilLabelValues, visibleOils } from "../src/lib/inspiredOils";
import { ALL_FULL, parsePermissions, type Permissions } from "../src/lib/permissions";

const only = (...m: string[]) => parsePermissions(Object.fromEntries(m.map((k) => [k, "view"])));
const SECRET = /Secret Tonka|2026-10/;
const oil = (id: string, internalName: string | null = null, date = "2026-12-19") => ({
  id, internalName, name: id.startsWith("batch-") ? "Secret Tonka - Batch 2026-10" : "Bought oil", supplier: "In-House", formulaId: null, deletedAt: null as Date | null,
  description: id.startsWith("batch-") ? "Formula Secret Tonka v2, batch 2026-10, 1 unit of 50 ml at 20%, made 2026-12-19" : "Sweet",
  date: new Date(`${date}T00:00:00Z`), updatedAt: new Date(0), targetVolume: 50, concentratePercent: 20, additives: [{ ingredientId: "m" }],
});
const batch = { id: "b", code: "2026-10", date: "2026-12-19", formulaId: "f", volumeMl: 50, concentration: 20 };
const formula = { id: "f", name: "Secret Tonka", version: 2, parentId: null, concentration: 20, deletedAt: null, createdAt: new Date(0), components: [] };
const days = { maturationDays: 14, macerationDays: 28 };

test("an oil made in-house gives away neither its formula nor its batch to somebody without Production", () => {
  const all = [oil("batch-b"), oil("batch-c", "Velvet"), oil("x")];
  for (const p of [only("oils"), only("oils", "formulas"), only("oils", "labels", "materials")]) {
    const seen = visibleOils(all, p);
    assert.doesNotMatch(JSON.stringify(seen), SECRET);
    assert.deepEqual(seen.map((o) => o.name), ["In-house oil", "Velvet", "Bought oil"]);
    assert.deepEqual(seen.map((o) => o.description), [null, null, "Sweet"]);
  }
  assert.equal(visibleOils(all, ALL_FULL), all, "the superadmin's list is not touched");
  assert.equal(visibleOils(all, only("production")), all, "Production shows formulas and batches");
});

test("in-house oils with one name are told apart by the day they were made, and by number on the same day", () => {
  const names = (...o: ReturnType<typeof oil>[]) => visibleOils(o, only("oils")).map((x) => x.name);
  assert.deepEqual(names(oil("batch-a"), oil("batch-b", null, "2026-12-20")), ["In-house oil, made 2026-12-19", "In-house oil, made 2026-12-20"]);
  assert.deepEqual(names(oil("batch-b"), oil("batch-a")), ["In-house oil, made 2026-12-19 (2)", "In-house oil, made 2026-12-19 (1)"], "the same number in any order");
  assert.deepEqual(names(oil("batch-a", "Velvet"), oil("batch-b", "Velvet", "2026-12-20")), ["Velvet, made 2026-12-19", "Velvet, made 2026-12-20"]);
});

test("Deleted names a deleted or waiting in-house oil the same way", () => {
  const uses = { formulas: [], accords: [], oils: [oil("batch-b")], made: [] };
  const needed = (p: Permissions) => [...materialUse(hideNames(uses, p)).get("m")!.neededBy];
  assert.deepEqual(needed(only("materials", "oils")), ["In-house oil"]);
  assert.deepEqual(needed(only("materials")), ["an inspired oil"]);
  assert.deepEqual(needed(ALL_FULL), ["Secret Tonka - Batch 2026-10"]);
});

test("a batch's label dates are worked out once, and left blank when the batch is gone", () => {
  assert.deepEqual(oilBatch(oil("batch-b"), [batch], days, true), { code: "2026-10", made: "2026-12-19", ready: "2027-01-30" });
  assert.deepEqual(oilBatch(oil("batch-b"), [batch], days, false), { code: "", made: "2026-12-19", ready: "2027-01-30" });
  assert.deepEqual(oilBatch(oil("batch-b"), [], days, true), { code: "", made: "2026-12-19", ready: "" });
  assert.equal(oilBatch(oil("x"), [batch], days, true), null, "a bought oil");
  const v = oilLabelValues({ oil: oil("batch-b"), formula: null, made: "2026-12-18", batch: { code: "", made: "2026-12-19", ready: "" } });
  assert.deepEqual([v.code, v.made, v.ready], ["", "2026-12-19", ""]);
});

/* ---- The pages themselves, called with stand-ins for the person and the database. */

const stub = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
let p: Permissions = ALL_FULL;
let oils = [oil("batch-b", "Velvet"), oil("batch-c"), oil("batch-gone", "Lost")];
const batches = [batch, { ...batch, id: "c" }];
const empty = async () => [];
stub("server-only", {});
stub("../src/lib/auth", { requireAccess: async () => ({}), requireAny: async () => ({}), permissionsOf: () => p, isOwner: () => false });
stub("../src/db/queries", {
  listInspiredOils: async () => oils, listInspiredOilRuns: empty, listLabelTemplates: empty, listBrandAssets: empty, listPhotoVersions: async () => ({}), listBatches: async () => batches,
  getBenchData: async () => ({ ingredients: [], accords: [], formulas: [formula], settings: { ...days, alcoholPricePerG: 0, defaultTargetVolume: 50 } }),
  listDeleted: async () => ({ materials: [], formulas: [], accords: [], inspiredOils: oils, bottles: [] }), listMaterialUses: async () => ({ formulas: [], accords: [], oils, made: [] }),
});
stub("../src/lib/orderStore", { readReturns: async () => ({}) });
for (const c of ["InspiredOilsClient", "LabelsClient", "DeletedClient"]) stub(`../src/components/${c}`, { [c]: () => null });
/* eslint-disable @typescript-eslint/no-require-imports */
const props = async (page: string) => ((await require(`../src/app/${page}/page`).default()) as ReactElement<Record<string, unknown>>).props;
/* eslint-enable @typescript-eslint/no-require-imports */

test("Oils sends the label dates to everybody, and the code and names only with Production", async () => {
  p = ALL_FULL;
  const full = (await props("inspired-oils")).oilBatches as Record<string, unknown>;
  assert.deepEqual(full["batch-b"], { code: "2026-10", made: "2026-12-19", ready: "2027-01-30" });
  p = only("oils", "labels");
  const sent = await props("inspired-oils");
  assert.deepEqual((sent.oilBatches as Record<string, unknown>)["batch-b"], { code: "", made: "2026-12-19", ready: "2027-01-30" });
  assert.deepEqual((sent.oilBatches as Record<string, unknown>)["batch-gone"], { code: "", made: "2026-12-19", ready: "" });
  assert.doesNotMatch(JSON.stringify(sent), SECRET);
});

test("Labels prints the same ready date with or without Production", async () => {
  type Name = { id: string; group: string; values: { ready: string; code: string }; madeAt?: string };
  const names = async () => (await props("labels")).names as Name[];
  p = ALL_FULL;
  const full = (await names()).find((n) => n.id === "oil:batch-b")!;
  assert.deepEqual([full.values.ready, full.values.code], ["2027-01-30", "2026-10"]);
  p = only("oils", "labels");
  const mine = await names();
  const own = mine.find((n) => n.id === "oil:batch-b")!;
  assert.deepEqual([own.values.ready, own.values.code, own.madeAt], ["2027-01-30", "", undefined]);
  assert.equal(mine.find((n) => n.id === "oil:batch-gone")!.values.ready, "");
  assert.ok(mine.every((n) => n.group === "Inspired oils"));
  assert.doesNotMatch(JSON.stringify(mine), SECRET);
  p = only("labels");
  assert.deepEqual(await names(), []);
  p = only("labels", "oils", "formulas");
  assert.doesNotMatch(JSON.stringify(await names()), /2026-10|Secret Tonka - /, "a formula they may open, never the batch");
});

test("Deleted lists an in-house oil without its formula or batch", async () => {
  oils = [{ ...oil("batch-b"), deletedAt: new Date(1) }];
  p = only("oils");
  const sent = await props("deleted");
  assert.equal((sent.rows as { name: string }[])[0].name, "In-house oil");
  assert.doesNotMatch(JSON.stringify(sent), SECRET);
});

test("the Privacy Mode switch follows what is saved, and starts the same on the server and in the browser", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "src", "components", "SettingsClient.tsx"), "utf8");
  assert.match(src, /useSyncExternalStore\(subscribePrivacy, getPrivacySnapshot, getPrivacyServerSnapshot\)/);
  assert.ok(!src.includes('localStorage.getItem("privacy_mode")'));
});

test("the menu calls only the superadmin Master perfumer", () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");
  assert.match(read("app/layout.tsx"), /isOwner\(user\) \? "Master perfumer" : user\.name \? user\.email : null/);
  assert.ok(!read("components/Sidebar.tsx").includes("Master perfumer"));
});
