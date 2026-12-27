import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8").replace(/\r\n/g, "\n");
/** The opening tag of the <Button> whose text is `label`. */
const buttonFor = (src: string, label: string) => {
  const at = src.indexOf(label);
  assert.ok(at > -1, `found "${label}"`);
  return src.slice(src.lastIndexOf("<Button", at), at);
};

for (const [file, save, weigh] of [
  ["FormulaBench.tsx", '"Save formula"', "Weigh batch"],
  ["AccordBench.tsx", "persist()}", "Weigh batch"],
] as const) {
  test(`${file}: Save is the one main button; Weigh batch is an ordinary one`, () => {
    const src = read("components", file);
    const saveTag = buttonFor(src, save);
    assert.ok(saveTag.includes('variant="primary"') && saveTag.includes('size="md"'), "Save is primary, at the shared size");
    const weighTag = buttonFor(src, weigh);
    assert.ok(!weighTag.includes('variant="primary"'), "Weigh batch does not compete with Save");
    assert.ok(weighTag.includes('size="md"'));
  });
}

test("logging an assessment does not compete with Save either", () => {
  const tag = buttonFor(read("components", "EvaluationsPanel.tsx"), "+ Log assessment");
  assert.ok(!tag.includes('variant="primary"') && tag.includes('size="md"'));
});

test("adding a line to the sheet does not compete with Save", () => {
  const picker = read("components", "ComponentPicker.tsx");
  const tag = picker.slice(picker.lastIndexOf("<Button", picker.lastIndexOf("Add\n")), picker.lastIndexOf("Add\n"));
  assert.ok(!tag.includes('variant="primary"') && tag.includes('size="md"') && tag.includes("onClick={add}"));
});

test("the brief panel uses the app's typeface and shows no empty picture frame", () => {
  const meta = read("components", "FormulaMeta.tsx");
  assert.ok(!meta.includes("font-serif"), "no stray serif");
  assert.ok(!meta.includes("No image"), "no placeholder box when there is no image");
  assert.ok(meta.includes('type="file"') || meta.includes("accept=\"image/*\""), "an image can still be added from the edit form");
});

test("a count is not coloured as a problem just because something is out of stock", () => {
  const bench = read("components", "FormulaBench.tsx");
  const stat = bench.slice(bench.indexOf('label="Materials"'), bench.indexOf('label="Materials"') + 520);
  assert.match(stat, /tone=\{analysis\.unresolved\.length > 0 \? "danger" : "default"\}/);
});

for (const page of ["formulas", "accords"]) {
  test(`${page}/[id]: the browser tab carries the name, and only for someone signed in`, () => {
    const src = read("app", page, "[id]", "page.tsx");
    assert.match(src, /export async function generateMetadata/);
    const meta = src.slice(src.indexOf("export async function generateMetadata"), src.indexOf("export default"));
    assert.ok(meta.includes(`allows(permissionsOf(user), "${page}", "view")`), "whoever may not open it never learns a name from the title");
    assert.ok(meta.includes("— Atelier"));
  });
}
