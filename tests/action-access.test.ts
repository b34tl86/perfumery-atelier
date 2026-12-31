import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

/*
 * Every server action can be called by anybody signed in, with any arguments,
 * whether or not a button for it is on their screen. This reads the source of
 * all of them, then calls them, so one without its guard cannot be added.
 */

const SRC = path.join(__dirname, "..", "src");
const ACTIONS = path.join(SRC, "app", "actions");
/** The only actions for people who are not signed in. */
const OPEN = ["app/invite/actions.ts", "app/login/actions.ts"];

/** What each action asks for. "&" needs both, "|" either. A type is looked up, never trusted. */
const EXPECTED: Record<string, Record<string, string>> = {
  "attachments.ts": {
    uploadAttachment: 'type of formData.get("parentType") edit',
    deleteAttachment: "attachment full",
    listAttachments: "type of parentType view",
    getAttachmentDownloadUrl: "attachment view",
  },
  "backup.ts": { createBackup: "owner", listPhotoFiles: "owner", createPhotoBackup: "owner", previewRestore: "owner", applyRestore: "owner" },
  "enrich.ts": {
    lookupMaterialInfo: "materials edit",
    suggestForIngredient: "materials edit",
    getShopPrice: "materials edit | shopping edit",
    findAtShops: "materials edit | shopping edit",
  },
  "extract.ts": { extractFromDocument: "materials edit | oils edit | formulas edit | accords edit" },
  "feeds.ts": {
    addFeed: "feeds edit",
    toggleFeed: "feeds edit",
    refreshAllFeeds: "feeds edit",
    removeFeed: "feeds full",
    removeFeedDirect: "feeds full",
    restoreFeed: "feeds full",
  },
  "index.ts": {
    saveInspiredOil: "oils edit",
    importOils: "oils edit",
    recordOilBottlingRun: "oils edit",
    lookupNextOilCode: "oils edit",
    editOilBottlingRun: "oils edit",
    saveOilLeft: "oils edit",
    saveOilInternalName: "oils edit",
    deleteInspiredOil: "oils full",
    deleteOilBottlingRun: "oils full",
    saveIngredient: "materials edit",
    importIngredients: "materials edit",
    compoundDilution: "materials edit",
    saveBottleLeft: "materials edit",
    addMaterialDilution: "materials edit",
    createQuickIngredient: "materials edit",
    bulkEditIngredients: "materials edit",
    saveFills: "materials edit",
    deleteIngredient: "materials full",
    lookupStockTransactions: "materials view",
    lookupWhereUsed: "materials view",
    lookupBottles: "materials view | production view",
    adjustStock: "materials edit | shopping edit",
    receiveOrder: "materials edit | shopping edit",
    undoDelivery: "materials edit | shopping edit",
    eraseMaterials: "owner",
    saveFormula: "formulas edit",
    saveFormulaMeta: "formulas edit",
    branchFormula: "formulas edit",
    deleteFormula: "formulas full",
    saveAccord: "accords edit",
    branchAccord: "accords edit",
    deleteAccord: "accords full",
    convertFormulaToAccord: "formulas full & accords edit",
    bulkConvertFormulasToAccords: "formulas full & accords edit",
    convertAccordToFormula: "accords full & formulas edit",
    bulkConvertAccordsToFormulas: "accords full & formulas edit",
    saveEvaluation: "evaluations edit",
    saveAccordEvaluation: "evaluations edit",
    deleteEvaluation: "evaluations full",
    deleteEvaluationDirect: "evaluations full",
    deleteAccordEvaluation: "evaluations full",
    deleteAccordEvaluationDirect: "evaluations full",
    restoreEvaluation: "evaluations full",
    restoreAccordEvaluation: "evaluations full",
    saveBatch: "production edit",
    updateBatch: "production edit",
    saveBatchInternalName: "production edit",
    setBatchDone: "production edit",
    recordWeighBatch: "production edit",
    deleteBatch: "production full",
    deleteBatchDirect: "production full",
    restoreBatch: "production full",
    saveSettings: "settings edit",
    saveManualRate: "settings edit",
    clearRateOverride: "settings edit",
    duplicateItem: 'type of formData.get("type") edit',
    importComposition: "type of input.target edit",
    bulkDelete: "type of type full",
    restoreItems: "type of type full",
  },
  "finance.ts": { saveExpense: "finance edit", deleteExpense: "finance full", logDelivery: "finance edit" },
  "labels.ts": {
    uploadBrandAsset: "labels edit | settings edit",
    deleteBrandAsset: "labels full | settings full",
    saveLabelTemplate: "labels edit",
    duplicateLabelTemplate: "labels edit",
    renameLabelTemplate: "labels edit",
    deleteLabelTemplate: "labels full",
  },
  "lookupOrder.ts": { saveLookupOrder: "settings edit" },
  "materialLists.ts": { addListName: "settings edit", keepListNames: "settings edit", changeListName: "settings edit", removeListName: "settings full" },
  "orders.ts": {
    connectBottles: "orders edit",
    recordBottles: "orders edit",
    undoBottles: "orders edit",
    saveOrder: "orders edit",
    setDelivered: "orders edit",
    setPaid: "orders edit",
    cancelOrder: "orders full",
    saveCustomer: "orders edit",
    deleteCustomer: "orders full",
    saveSellingPrice: "orders edit",
  },
  "perfume.ts": { findPerfume: "formulas edit | oils edit", findPerfumePhotos: "formulas edit | oils edit" },
  "photo.ts": {
    findShopPhoto: "materials edit",
    saveMaterialPhoto: "materials edit",
    findPhotosFor: "materials edit",
    saveFoundPhotos: "materials edit",
    getMaterialPhoto: "materials view",
    saveOilPhoto: "oils edit",
  },
  "shopping.ts": { saveShoppingLines: "materials edit | shopping edit" },
  "suppliers.ts": { addSupplier: "settings edit", removeSupplier: "settings full" },
  "users.ts": {
    inviteUser: "owner",
    makeResetLink: "owner",
    cancelInvitation: "owner",
    savePermissions: "owner",
    switchUser: "owner",
    resetTwoStep: "owner",
    saveUser: "owner",
    requireTwoStep: "owner",
    signOutUser: "owner",
    removeUser: "owner",
  },
};

const parse = (text: string, name = "x.ts") => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.[cm]?[jt]sx?$/.test(e.name) ? [path.join(dir, e.name)] : []));

const hasDirective = (statements: readonly ts.Statement[]) => {
  for (const s of statements) {
    if (!ts.isExpressionStatement(s) || !ts.isStringLiteral(s.expression)) return false;
    if (s.expression.text === "use server") return true;
  }
  return false;
};

/** Whether the whole file is actions, and how many functions inside it are one by themselves. */
function serverParts(source: ts.SourceFile) {
  let inline = 0;
  const visit = (node: ts.Node) => {
    if (ts.isBlock(node) && hasDirective(node.statements)) inline++;
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { whole: hasDirective(source.statements), inline };
}

type Fn = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;
const isFn = (n: ts.Node | undefined): n is Fn => !!n && (ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n));

/** Every exported action by name. Throws on an export it cannot follow to a function in the same file. */
function exportedActions(source: ts.SourceFile): Map<string, Fn> {
  const local = new Map<string, ts.Node | undefined>();
  const out = new Map<string, Fn>();
  const unread = (n: ts.Node): never => {
    throw new Error(`cannot read this export: ${n.getText(source).slice(0, 80)}`);
  };
  for (const s of source.statements) {
    if (ts.isFunctionDeclaration(s) && s.name && s.body) local.set(s.name.text, s);
    if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name)) local.set(d.name.text, d.initializer);
  }
  const add = (name: string, from: string, at: ts.Node) => {
    const fn = local.get(from);
    if (isFn(fn)) out.set(name, fn);
    else unread(at);
  };
  for (const s of source.statements) {
    if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) continue;
    if (ts.isExportAssignment(s)) unread(s);
    if (ts.isExportDeclaration(s)) {
      if (s.isTypeOnly) continue;
      if (s.moduleSpecifier || !s.exportClause || !ts.isNamedExports(s.exportClause)) unread(s);
      for (const e of (s.exportClause as ts.NamedExports).elements) if (!e.isTypeOnly) add(e.name.text, (e.propertyName ?? e.name).text, s);
      continue;
    }
    const exported = ts.canHaveModifiers(s) && ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    if (ts.isFunctionDeclaration(s) && s.name) add(s.name.text, s.name.text, s);
    else if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        if (ts.isIdentifier(d.name)) add(d.name.text, d.name.text, s);
        else unread(s);
      }
    } else unread(s);
  }
  return out;
}

const GUARDS = ["requireOwner", "requireAccess", "requireAny", "requireAttachment"];
const literal = (n: ts.Node | undefined) => (n && ts.isStringLiteral(n) ? n.text : "?");

/** The guard a statement awaits, in the words of the table, or null. */
function guardOf(s: ts.Statement | undefined): string | null {
  let e: ts.Expression | undefined;
  if (s && ts.isExpressionStatement(s)) e = s.expression;
  if (s && ts.isVariableStatement(s) && s.declarationList.declarations.length === 1) e = s.declarationList.declarations[0].initializer;
  if (!e || !ts.isAwaitExpression(e) || !ts.isCallExpression(e.expression)) return null;
  const { expression: callee, arguments: args } = e.expression;
  switch (callee.getText()) {
    case "requireOwner":
      return "owner";
    case "requireAttachment":
      return `attachment ${literal(args[1])}`;
    case "requireAccess": {
      const what = args[0];
      const typed = what && ts.isCallExpression(what) && what.expression.getText() === "moduleOf";
      return `${typed ? `type of ${what.arguments[0].getText()}` : literal(what)} ${literal(args[1])}`;
    }
    case "requireAny":
      return args.map((a) => (ts.isArrayLiteralExpression(a) ? a.elements.map(literal).join(" ") : "?")).join(" | ");
  }
  return null;
}

/** Every guard at the top of a function, before anything else happens. */
function guardsOf(fn: Fn): string[] {
  const found: string[] = [];
  if (!fn.body || !ts.isBlock(fn.body)) return found;
  for (const s of fn.body.statements) {
    const guard = guardOf(s);
    if (!guard) break;
    found.push(guard);
  }
  return found;
}

const countCalls = (node: ts.Node, names: string[]): number => {
  let n = ts.isCallExpression(node) && names.includes(node.expression.getText()) ? 1 : 0;
  ts.forEachChild(node, (c) => void (n += countCalls(c, names)));
  return n;
};

const files = fs.readdirSync(ACTIONS).sort();
const sources = new Map(files.map((f) => [f, parse(fs.readFileSync(path.join(ACTIONS, f), "utf8"), f)]));

test("the reader finds actions however they are written, and stops at what it cannot read", () => {
  const read = (text: string) => [...exportedActions(parse(text))].map(([name, fn]) => `${name}: ${guardsOf(fn).join(" & ")}`);
  assert.deepEqual(read('export async function a() { await requireOwner(); }'), ["a: owner"]);
  assert.deepEqual(read('export const a = async (id: string) => { const u = await requireAccess("oils", "edit"); };'), ["a: oils edit"]);
  assert.deepEqual(read('const a = async function () { await requireAny(["oils", "edit"], ["labels", "view"]); }; export { a as b };'), ["b: oils edit | labels view"]);
  assert.deepEqual(read("export type A = string; export interface B { c: 1 }"), []);
  for (const bare of [
    "export async function a() { work(); await requireOwner(); }",
    "export async function a() { try { await requireOwner(); } catch {} }",
    "export async function a() { requireOwner(); }",
    "export async function a() { if (x) await requireOwner(); }",
    "export const a = async () => work();",
  ]) assert.deepEqual(read(bare), ["a: "], bare);
  for (const odd of ['export { a } from "./b";', 'export * from "./b";', "export default async function () {}", "export default a;", "export const a = wrap(async () => {});", "export const { a } = b;", "export class A {}"]) {
    assert.throws(() => read(odd), /cannot read/, odd);
  }
});

test("server actions live only in the known files", () => {
  const whole: string[] = [];
  for (const file of walk(SRC)) {
    const name = path.relative(SRC, file).replace(/\\/g, "/");
    const parts = serverParts(parse(fs.readFileSync(file, "utf8"), name));
    assert.equal(parts.inline, 0, `${name} has an action inside a function; put it in src/app/actions`);
    if (parts.whole) whole.push(name);
  }
  assert.deepEqual(whole.sort(), [...files.map((f) => `app/actions/${f}`), ...OPEN].sort());
  assert.equal(serverParts(parse('const a = async () => { "use server"; };')).inline, 1);
});

test("every action starts with the guard in the table", () => {
  const found = Object.fromEntries([...sources].map(([f, s]) => [f, Object.fromEntries([...exportedActions(s)].map(([name, fn]) => [name, guardsOf(fn).join(" & ")]))]));
  assert.deepEqual(found, EXPECTED);
});

test("no guard is anywhere else, or replaced by one of the file's own", () => {
  for (const [file, source] of sources) {
    const atTop = [...exportedActions(source).values()].reduce((n, fn) => n + guardsOf(fn).length, 0);
    const helper = source.statements.find((s) => ts.isFunctionDeclaration(s) && s.name?.text === "requireAttachment");
    const inHelper = helper ? countCalls(helper, GUARDS) : 0;
    assert.equal(countCalls(source, GUARDS), atTop + inHelper, `${file}: a guard inside a try, a condition or a helper`);
    assert.equal(countCalls(source, ["requireSession"]), helper ? 1 : 0, `${file}: signed in is not enough`);
    const real = source.statements.some((s) => ts.isImportDeclaration(s) && literal(s.moduleSpecifier) === "@/lib/auth");
    assert.ok(real, `${file} uses the guards in lib/auth`);
    const own = source.statements.flatMap((s) => (ts.isFunctionDeclaration(s) && s.name ? [s.name.text] : ts.isVariableStatement(s) ? s.declarationList.declarations.map((d) => d.name.getText()) : []));
    assert.ok(!own.some((n) => ["requireOwner", "requireAccess", "requireAny", "requireSession", "moduleOf"].includes(n)), file);
  }
});

/* ---- The same actions, called. Stand-ins take the place of the request and the database. */

const stub = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
let user = { role: "member", permissions: "{}" };
let rows: unknown[] = [];
let writes: { op: string; table: unknown; values?: Record<string, unknown>; onConflict?: Record<string, unknown> }[] = [];
/** Answers every query with `rows` and keeps what was written. */
const chain = (op: string, table?: unknown): unknown =>
  new Proxy(() => {}, {
    get: (_, key) => {
      if (key === "then") return (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve(rows).then(ok, no);
      return (...args: unknown[]) => {
        if (key === "insert" || key === "update" || key === "delete" || key === "execute" || key === "batch") writes.push({ op: String(key), table: args[0] });
        if (key === "onConflictDoUpdate") writes.at(-1)!.onConflict = (args[0] as { set: Record<string, unknown> }).set;
        if (key === "values" || key === "set") writes.at(-1)!.values = args[0] as Record<string, unknown>;
        return chain(op, table);
      };
    },
  });
process.env.AUTH_SECRET = "t".repeat(40);
stub("server-only", {});
stub("next/cache", { revalidatePath: () => {}, unstable_cache: (fn: unknown) => fn });
stub("next/navigation", {
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
});
stub("../src/db", { getDb: () => chain("db"), uid: () => "new-id" });
stub("../src/lib/users", { findUserById: async () => ({ id: "u1", email: "a@example.invalid", name: "A", sessionVersion: 1, disabledAt: null, totpEnabledAt: new Date(), twoStepRequired: false, ...user }) });
/* eslint-disable @typescript-eslint/no-require-imports */
const { issueSession } = require("../src/lib/session") as typeof import("../src/lib/session");
stub("next/headers", { cookies: async () => ({ get: () => ({ value: issueSession({ userId: "u1", sessionVersion: 1 }) }) }) });
const load = (file: string) => require(`../src/app/actions/${file}`) as Record<string, (...args: unknown[]) => Promise<unknown>>;
/* eslint-enable @typescript-eslint/no-require-imports */

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const as = (permissions: Record<string, string>, role = "member") => {
  user = { role, permissions: JSON.stringify(permissions) };
  writes = [];
  rows = [];
};
const ALL = ["materials", "shopping", "oils", "formulas", "accords", "evaluations", "production", "labels", "feeds", "settings"];
const everywhere = (level: string) => Object.fromEntries(ALL.map((m) => [m, level]));
/** Arguments for the actions that find their module from what they are sent. */
const ARGS: Record<string, unknown[]> = {
  uploadAttachment: [form({ parentType: "formula", parentId: "f" })],
  listAttachments: ["formula", "f"],
  duplicateItem: [form({ type: "formula", id: "f" })],
  importComposition: [{ target: "formula", name: "", lines: [] }],
  bulkDelete: ["formulas", ["f"]],
  restoreItems: ["formulas", ["f"]],
};

test("a person one level short in every module is refused by every action, before anything is written", async () => {
  const below: Record<string, string> = { view: "none", edit: "view", full: "edit" };
  for (const file of files) {
    for (const [name, action] of Object.entries(load(file))) {
      const guard = EXPECTED[file][name];
      const levels = [...guard.matchAll(/\b(view|edit|full)\b/g)].map((m) => m[1]);
      for (const p of guard === "owner" ? [everywhere("full")] : levels.map((l) => everywhere(below[l]))) {
        as(p);
        rows = [{ id: "x", parentType: "formula" }];
        await assert.rejects(action(...(ARGS[name] ?? [form({})])), { message: guard === "owner" ? "redirect /" : "redirect /no-access" }, name);
        assert.deepEqual(writes, [], `${name} wrote nothing`);
      }
    }
  }
});

test("each side of a move is needed", async () => {
  const { convertFormulaToAccord, convertAccordToFormula } = load("index.ts");
  as({ formulas: "full", accords: "view" });
  await assert.rejects(convertFormulaToAccord(form({ id: "f" })), /no-access/);
  as({ formulas: "edit", accords: "edit" });
  await assert.rejects(convertFormulaToAccord(form({ id: "f" })), /no-access/);
  await assert.rejects(convertAccordToFormula(form({ id: "a" })), /no-access/);
  as({ formulas: "full", accords: "edit" });
  await assert.rejects(convertFormulaToAccord(form({ id: "f" })), { message: "redirect /accords" });
});

test("an unknown type is refused to everybody, and a type from another module opens nothing", async () => {
  const { bulkDelete, restoreItems, duplicateItem, importComposition } = load("index.ts");
  const { listAttachments } = load("attachments.ts");
  as({}, "owner");
  for (const type of ["labels", "", "constructor", undefined]) {
    await assert.rejects(bulkDelete(type, ["x"]), /no-access/);
    await assert.rejects(restoreItems(type, ["x"]), /no-access/);
    await assert.rejects(listAttachments(type, "x"), /no-access/);
  }
  // Materials alone must not open the formulas branch these fall back to.
  as({ materials: "full" });
  rows = [{ id: "f", name: "Secret" }];
  for (const type of ["ingredient", "ingredients"]) {
    await assert.rejects(duplicateItem(form({ type, id: "f" })), /not found/);
    const line = { key: "k", name: "A", parts: 1, dilution: 100, refId: "i", confidence: "exact" };
    assert.equal(((await importComposition({ target: type, name: "x", lines: [line] })) as { ok: boolean }).ok, false);
  }
  assert.deepEqual(writes, []);
});

test("an attachment's own record decides, whatever the person may do elsewhere", async () => {
  const { deleteAttachment, getAttachmentDownloadUrl } = load("attachments.ts");
  as({ materials: "full" });
  rows = [{ id: "x", parentType: "formula", dataUrl: "data:secret", fileName: "a" }];
  await assert.rejects(getAttachmentDownloadUrl("x"), /no-access/);
  await assert.rejects(deleteAttachment("x"), /no-access/);
  assert.deepEqual(writes, []);
  as({ formulas: "view" });
  rows = [{ id: "x", parentType: "formula", dataUrl: "data:secret", fileName: "a" }];
  assert.deepEqual(await getAttachmentDownloadUrl("x"), { ok: true, url: "data:secret", fileName: "a" });
  await assert.rejects(deleteAttachment("x"), /no-access/);
});

test("changing materials in bulk cannot delete them or put them back", async () => {
  const { bulkEditIngredients } = load("index.ts");
  as({ materials: "edit" });
  await bulkEditIngredients(["m"], { deletedAt: new Date(), organLocation: "A1" });
  assert.deepEqual(writes.map((w) => w.values), [{ organLocation: "A1" }]);
  writes = [];
  await bulkEditIngredients(["m"], { deletedAt: null });
  assert.deepEqual(writes, []);
});

test("only the superadmin changes the AI model and keys", async () => {
  const { saveSettings } = load("index.ts");
  const kept = { aiModel: "kept-model", googleApiKey: "kept-g", openaiApiKey: "kept-o", anthropicApiKey: "kept-a" };
  const ai = () => {
    const v = writes.at(-1)!.values!;
    return Object.fromEntries(Object.keys(kept).map((k) => [k, v[k]]));
  };
  const typed = form({ houseName: "New", aiModel: "m", googleApiKey: "g", openaiApiKey: "o", clearAnthropicApiKey: "1" });
  as(everywhere("full"));
  rows = [kept];
  assert.equal(await saveSettings(typed), undefined, "nothing comes back");
  assert.deepEqual(ai(), kept);
  assert.equal(writes.at(-1)!.values!.houseName, "New", "the rest is saved");
  as({}, "owner");
  rows = [kept];
  await saveSettings(typed);
  const { openSecret } = require("../src/lib/totp") as typeof import("../src/lib/totp");
  const saved = ai();
  assert.equal(saved.aiModel, "m");
  assert.equal(saved.anthropicApiKey, "", "the cleared key is emptied");
  // Keys are stored sealed, not in the clear, and unseal back to what was typed.
  assert.notEqual(saved.googleApiKey, "g", "the key is not stored in plaintext");
  assert.equal(openSecret(saved.googleApiKey as string, "atelier-apikey"), "g");
  assert.equal(openSecret(saved.openaiApiKey as string, "atelier-apikey"), "o");
});

test("stock history names batches and oils only to those who may see them", async () => {
  const { lookupStockTransactions } = load("index.ts");
  const history = [
    { id: "1", refType: "batch", refId: "b1", note: "Production draw for batch B-1", deltaG: -1 },
    { id: "r1", oilId: "bought", refType: "oil_run", refId: "r1", note: "Bottling of Secret", deltaG: -2 },
    { id: "3", refType: "manual", refId: null, note: "Counted", deltaG: 3 },
  ];
  const notes = async (p: Record<string, string>) => {
    as(p);
    rows = history;
    return ((await lookupStockTransactions("m")) as typeof history).map((t) => [t.refId, t.note, t.deltaG]);
  };
  assert.deepEqual(await notes({ materials: "view" }), [[null, null, -1], [null, null, -2], [null, "Counted", 3]]);
  assert.deepEqual(await notes({ materials: "view", oils: "view" }), [[null, null, -1], ["r1", "Bottling of Secret", -2], [null, "Counted", 3]]);
  assert.deepEqual(await notes({ materials: "view", production: "view" }), history.map((t) => [t.refId, t.note, t.deltaG]));
  // Bottling an in-house oil writes its name, which holds the formula and the batch. Nothing here says what "r2" bottled.
  history[1] = { ...history[1], oilId: "batch-2", id: "2", refId: "r2", note: "Bottling 3 × 50 ml of Secret (EDP) - Batch 2026-10 (OIL-1)" };
  assert.deepEqual((await notes({ materials: "view", oils: "view" }))[1], ["r2", "Bottling 3 × 50 ml", -2]);
  assert.equal((await notes({ materials: "view", production: "view" }))[1][1], history[1].note);
});

test("saving an in-house oil without Production never touches its name or description", async () => {
  const { saveInspiredOil, importOils } = load("index.ts");
  const typed = form({ id: "batch-1", name: "In-house oil", description: "typed", internalName: "Velvet", price: "5" });
  as({ oils: "edit" });
  await saveInspiredOil(typed);
  const kept = writes.at(-1)!.onConflict!;
  assert.ok(!("name" in kept) && !("description" in kept));
  assert.deepEqual([kept.internalName, kept.price], ["Velvet", 5], "the rest is saved");
  as({ oils: "edit" });
  await saveInspiredOil(form({ id: "bought", name: "New name", description: "typed" }));
  assert.equal(writes.at(-1)!.onConflict!.name, "New name", "a bought oil is theirs to rename");
  as({ oils: "edit", production: "view" });
  await saveInspiredOil(typed);
  assert.equal(writes.at(-1)!.onConflict!.description, "typed", "who sees them may change them");

  const row = { id: "batch-1", set: { name: "In-house oil", description: "typed", price: 7 } };
  as({ oils: "edit" });
  await importOils([row]);
  const set = writes.find((w) => w.values)!.values!;
  assert.ok(!("name" in set) && !("description" in set) && set.price === 7);
  as({ oils: "edit", production: "view" });
  await importOils([row]);
  assert.equal(writes.find((w) => w.values)!.values!.name, "In-house oil");
});
