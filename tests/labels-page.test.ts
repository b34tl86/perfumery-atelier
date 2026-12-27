import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { renderErrorText, issueText } from "../src/components/LabelPreview";
import { starterTemplate, type LabelTemplate } from "../src/lib/labelTemplate";
import { mayLeave, setLeaveGuard } from "../src/lib/leaveGuard";

const src = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8").replace(/\r\n/g, "\n");
const body = (file: string, fn: string) => {
  const s = src(file);
  const start = s.indexOf(`export async function ${fn}(`);
  assert.ok(start >= 0, `${fn} exists`);
  const next = s.indexOf("\nexport ", start + 1);
  return s.slice(start, next < 0 ? undefined : next);
};

test("Labels sits in the sidebar under Make, after Production", () => {
  const s = src("src/components/Sidebar.tsx");
  const prod = s.indexOf('{ href: "/production", label: "Production"');
  const labels = s.indexOf('{ href: "/labels", label: "Labels"');
  assert.ok(prod >= 0 && labels > prod, "Labels follows Production");
  assert.ok(!s.slice(prod, labels).includes("title:"), "in the same group");
});

test("saving a template checks the access, the paper and the layout", () => {
  const save = body("src/app/actions/labels.ts", "saveLabelTemplate");
  for (const call of ["requireAccess(", "parsePaper(", "parseLayout(", 'revalidatePath("/labels")']) assert.ok(save.includes(call), call);
  for (const fn of ["duplicateLabelTemplate", "renameLabelTemplate", "deleteLabelTemplate"]) {
    const b = body("src/app/actions/labels.ts", fn);
    assert.ok(b.includes("requireAccess(") && b.includes('revalidatePath("/labels")'), fn);
  }
});

test("deleting a template only marks it deleted", () => {
  const del = body("src/app/actions/labels.ts", "deleteLabelTemplate");
  assert.ok(/deletedAt: new Date\(\)/.test(del));
  assert.ok(!src("src/app/actions/labels.ts").includes("db.delete(labelTemplates)"));
});

test("the template and asset lists never read file contents or deleted templates", () => {
  const q = src("src/db/queries.ts");
  const assets = q.slice(q.indexOf("export async function listBrandAssets"), q.indexOf("export async function listIngredients"));
  assert.ok(!assets.includes("dataUrl") && assets.includes("mime: brandAssets.mime"));
  const templates = q.slice(q.indexOf("export async function listLabelTemplates"));
  assert.ok(templates.includes("isNull(labelTemplates.deletedAt)") && templates.includes("asc(labelTemplates.name)"));
});

test("the page is signed-in only and unsaved work is guarded", () => {
  assert.ok(src("src/app/labels/page.tsx").includes('await requireAccess("labels", "view")'));
  const client = src("src/components/LabelsClient.tsx");
  assert.ok(client.includes('"beforeunload"'));
  assert.ok(/confirm\(/.test(client), "switching templates with unsaved changes asks first");
});

test("layout issues and render errors read in plain words", () => {
  const t = { id: "t", ...starterTemplate("T", "Maison Rivera Perfumery") } as LabelTemplate;
  assert.equal(
    issueText({ elementId: "title", kind: "overflow", detail: "does not fit in 2 lines at 12 pt" }, t),
    "'Internal name' doesn't fit — shorten it, lower the size or allow more lines",
  );
  assert.match(issueText({ elementId: "volume", kind: "overflow", detail: "the label is too short for everything on it" }, t), /too short/);
  const orn = t.layout.elements.find((e) => e.kind === "ornament")!.id;
  assert.match(issueText({ elementId: orn, kind: "overflow", detail: "the label is too short for everything on it" }, t), /from the ornament down/);
  assert.match(issueText({ elementId: "house", kind: "unknown-field", detail: "titel" }, t), /\{titel\}/);
  const assets = [{ id: "f1", kind: "font", name: "Didot Light" }];
  assert.equal(renderErrorText(new Error("Font f1 could not be loaded"), assets), "The font 'Didot Light' could not be loaded");
  assert.match(renderErrorText(new Error("Font gone could not be loaded"), assets), /no longer in the brand library/);
});

test("in-app navigation off the page asks first while there are unsaved changes", () => {
  const client = src("src/components/LabelsClient.tsx");
  assert.ok(client.includes('document.addEventListener("click", onClick, true)'), "capture-phase link guard");
  assert.ok(/if \(leaving\(a\.href\) && !ask\(\)\) \{\n\s+e\.preventDefault\(\);\n\s+e\.stopPropagation\(\);/.test(client), "a declined leave stops the link");
  assert.ok(/e\.metaKey \|\| e\.ctrlKey \|\| e\.shiftKey \|\| e\.altKey/.test(client), "modified clicks open elsewhere and are left alone");
  assert.ok(client.includes('e.returnValue = ""'), "older Chromium");
  assert.ok(client.includes("setLeaveGuard(") && src("src/components/CommandPalette.tsx").includes("if (mayLeave(item.href)) router.push(item.href)"), "the palette asks too");
});

test("the leave guard answers only while a page has registered one", () => {
  assert.equal(mayLeave("/production"), true);
  setLeaveGuard((href) => href === "/labels");
  assert.equal(mayLeave("/production"), false);
  assert.equal(mayLeave("/labels"), true);
  setLeaveGuard(null);
  assert.equal(mayLeave("/production"), true);
});

test("errors look like errors, and a failed render neither shows the old label nor drops the outlines", () => {
  const client = src("src/components/LabelsClient.tsx");
  assert.ok(/toast\.error \? "border border-danger\/40 bg-ink-900 text-danger"/.test(client));
  assert.ok(client.includes("clearTimeout(toastTimer.current)"), "a newer toast is not cut short by an older timer");
  for (const fail of ["Save failed", "Delete failed", "Rename failed", "Duplicate failed"]) assert.ok(client.includes(`"${fail}", true)`), fail);
  const preview = src("src/components/LabelPreview.tsx");
  const onError = preview.slice(preview.indexOf(".catch((err) =>"), preview.indexOf("return () => {", preview.indexOf(".catch((err) =>")));
  assert.ok(!onError.includes("setIssues([])") && onError.includes("lastIssues.current") && onError.includes("clearRect("));
  // Starter templates share element ids: another template's outlines must not land on this one's rows.
  assert.match(preview, /if \(shownId\.current !== template\.id\) \{\s*shownId\.current = template\.id;\s*lastIssues\.current = \[\];/);
});
