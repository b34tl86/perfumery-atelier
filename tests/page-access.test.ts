import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

/*
 * Opening an address is guarded on the server, before anything is read; the
 * menu only saves people from walking into the guard. This reads the source of
 * every page and of every component that calls an action.
 */

const SRC = path.join(__dirname, "..", "src");
const files = (dir: string, name: RegExp): string[] =>
  fs.readdirSync(path.join(SRC, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`, name) : name.test(e.name) ? [`${dir}/${e.name}`] : []));
const read = (file: string) => fs.readFileSync(path.join(SRC, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** For people who may not be signed in, or who have just been refused. */
const OPEN = ["login", "register", "reset", "offline", "invite", "no-access"];

const GUARDS: Record<string, string> = {
  "app/page.tsx": "requireSession()",
  "app/deleted/page.tsx": 'requireAny(["materials", "view"], ["formulas", "view"], ["accords", "view"], ["oils", "view"], ["production", "view"])',
  "app/settings/page.tsx": "requireSession()",
  "app/ui-playground/page.tsx": "requireOwner()",
  "app/ingredients/page.tsx": 'requireAccess("materials", "view")',
  "app/shopping/page.tsx": 'requireAccess("shopping", "view")',
  "app/inspired-oils/page.tsx": 'requireAccess("oils", "view")',
  "app/formulas/page.tsx": 'requireAccess("formulas", "view")',
  "app/formulas/[id]/page.tsx": 'requireAccess("formulas", "view")',
  "app/formulas/compare/page.tsx": 'requireAccess("formulas", "view")',
  "app/accords/page.tsx": 'requireAccess("accords", "view")',
  "app/accords/[id]/page.tsx": 'requireAccess("accords", "view")',
  "app/accords/compare/page.tsx": 'requireAccess("accords", "view")',
  "app/evaluations/page.tsx": 'requireAccess("evaluations", "view")',
  "app/production/page.tsx": 'requireAccess("production", "view")',
  "app/orders/page.tsx": 'requireAccess("orders", "view")',
  "app/orders/customers/[id]/page.tsx": 'requireAccess("orders", "view")',
  "app/finance/page.tsx": 'requireAccess("finance", "view")',
  "app/labels/page.tsx": 'requireAccess("labels", "view")',
  "app/feeds/page.tsx": 'requireAccess("feeds", "view")',
  "app/import/page.tsx": 'requireAny(["materials", "edit"], ["oils", "edit"], ["formulas", "edit"], ["accords", "edit"])',
};

const pages = files("app", /^page\.tsx$/).filter((f) => !OPEN.includes(f.split("/")[1]));

test("every page is guarded by its own module before it reads anything", () => {
  assert.deepEqual([...pages].sort(), Object.keys(GUARDS).sort(), "a new page is added to this list with its guard");
  for (const file of pages) {
    const source = read(file);
    const body = source.slice(source.indexOf("export default async function"));
    const guard = body.indexOf(`await ${GUARDS[file]}`);
    assert.ok(guard > 0, `${file}: ${GUARDS[file]}`);
    assert.equal(body.indexOf("await "), guard, `${file}: nothing is awaited before the guard`);
    if (GUARDS[file] === "requireSession()") assert.ok(source.includes("permissionsOf("), `${file} works out what this person may see`);
  }
});

test("a record's name is in the tab's title only for somebody who may open it", () => {
  for (const [file, module] of [["app/formulas/[id]/page.tsx", "formulas"], ["app/accords/[id]/page.tsx", "accords"]]) {
    const source = read(file);
    const title = source.slice(source.indexOf("function generateMetadata"), source.indexOf("export default"));
    assert.match(title, new RegExp(`if \\(!user \\|\\| !allows\\(permissionsOf\\(user\\), "${module}", "view"\\)\\) return fallback;`), file);
    assert.ok(title.indexOf("return fallback") < title.indexOf("load"), `${file}: decided before the record is read`);
  }
});

test("being refused also brings the menu, the search and the buttons up to date", () => {
  // They are in the layout, which stays as it was from page to page.
  assert.match(read("app/no-access/page.tsx"), /<RefreshLayout \/>/);
  assert.match(read("components/RefreshLayout.tsx"), /useEffect\(\(\) => router\.refresh\(\), \[router\]\)/);
});

test("the library goes to no page, and not to the search, without being filtered", () => {
  for (const file of [...pages, "components/PaletteProvider.tsx", "app/layout.tsx"]) {
    const source = read(file);
    const reads = source.match(/getBenchData\(\)/g)?.length ?? 0;
    const filtered = source.match(/getBenchData\(\)\.then\(\((\w+)\) => visibleData\(\1, p\b/g)?.length ?? 0;
    assert.equal(filtered, reads, file);
  }
});

test("batches, evaluations, oils and label designs are read only for who may see them", () => {
  /** Where the page itself is that module, or shows it. Labels of in-house oils take their dates from the batch, through oilBatch. */
  const own: Record<string, string[]> = {
    "app/production/page.tsx": ["listBatches", "listInspiredOils"],
    "app/inspired-oils/page.tsx": ["listInspiredOils", "listBatches"],
    "app/labels/page.tsx": ["listLabelTemplates", "listBatches"],
    "app/evaluations/page.tsx": ["listEvaluations"],
  };
  for (const file of pages) {
    const source = read(file);
    for (const [, name] of source.matchAll(/\b(listBatches|listEvaluations|listAccordEvaluations|listInspiredOils|listLabelTemplates)\(/g)) {
      if (own[file]?.includes(name)) continue;
      assert.match(source, new RegExp(`\\? ${name}\\(`), `${file}: ${name} is behind a permission`);
    }
    if (/listInspiredOils\(|listDeleted\(/.test(source) && file !== "app/production/page.tsx") assert.match(source, /visibleOils\(/, `${file}: in-house oils give away formulas and batches`);
  }
});

test("every component that calls an action asks what the person may do", () => {
  /** Opened only from a button, tab or panel that has asked already. */
  const OPENED_BY: Record<string, string> = {
    AutoFillReview: "Auto-fill in IngredientsClient and FormulaBench",
    BulkEditModal: "Edit in IngredientsClient and the benches",
    BulkPhotos: "Get photos in IngredientsClient",
    DilutionCalculator: "Dilute in IngredientsClient",
    MaterialImport: "Import in IngredientsClient",
    MaterialEditor: "Edit in MaterialModal",
    MaterialPhoto: "MaterialModal",
    FindAtShops: "MaterialEditor",
    ShopPrice: "MaterialEditor",
    OilImport: "Import in InspiredOilsClient",
    PerfumeLookup: "Edit details of a formula or an oil",
    ImportClient: "Import",
    FormulaAssistant: "Ask AI in FormulaBench",
    LabelElementFields: "LabelEditor",
    BackupPanel: "SettingsClient, for the superadmin",
    UsersPanel: "SettingsClient, for the superadmin",
    BottleStock: "Orders, a page for the owner",
    CustomersPanel: "Orders, a page for the owner",
    OrderWindow: "Orders, a page for the owner",
    PriceList: "Orders, a page for the owner",
    FinanceClient: "Finance, a page for the owner",
    ExpenseWindow: "Finance, a page for the owner",
    // Imported by nothing.
    AccordsClient: "nothing",
    FormulasClient: "nothing",
  };
  for (const file of files("components", /\.tsx$/)) {
    const source = read(file);
    const name = path.basename(file, ".tsx");
    if (!/import \{(?! type)[^}]*\} from "@\/app\/actions/.test(source) || name in OPENED_BY) continue;
    assert.ok(source.includes("useCan()"), `${file} calls an action without useCan`);
  }
  const prefs = read("components/bench-prefs.tsx");
  assert.match(prefs, /createContext<Permissions>\(parsePermissions\(null\)\)/, "outside the provider nothing is offered");
});
