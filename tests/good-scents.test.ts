import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { findOnGoodScents, readGoodScents } from "../src/lib/goodScents";

const row = (cas: string, id: string, name: string, before = "") =>
  `<tr><td>${cas}</td>\n<td>${before && `<div class="chtols">${before}</div>`}<a href="#" onclick="openMainWindow('/data/${id}.html');return false;">${name}</a>\nEC: 1<br /></td></tr>\n`;
const ranges = `<a href="/allproc-2.html">124-04-9 to 764-38-5</a><a href="/allproc-5.html">7784-28-3 to 9000-85-5</a><a href="/allproc-9.html">68037-26-3 to 84012-34-0</a>`;

const triplal = `<h1 itemscope><span itemprop="name">2,4-ivy carbaldehyde</span> <br /><span class="headsynonym">triplal (IFF)</span></h1><table>
<tr><td class="radw8">CAS Number: </td><td>68039-49-6</td><td><a href="/opl/x.html">3D/inchi</a></td></tr>
<tr><td>FEMA Number:</td><td><a href="x">4505</a> (Z,E)-2,4-dimethyl</td></tr>
<tr><td>Appearance:</td><td>colorless to pale yellow clear liquid (est)</td></tr>
<tr><td>Specific Gravity:</td><td>0.93200 to 0.94000 @ 25.00 &#176;C. </td></tr>
<tr><td>Specific Gravity:</td><td>0.93300 to 0.94100 @ 20.00 &#176;C. </td></tr>
<tr><td>Refractive Index:</td><td>1.46900 to 1.47500 @ 20.00 &#176;C. </td></tr>
<tr><td>Flash Point:</td><td> 151.00 &#176;F. TCC ( 66.11 &#176;C. ) </td></tr>
<tr><td>Soluble in:</td></tr><tr><td>&nbsp;</td><td>alcohol</td></tr><tr><td>&nbsp;</td><td>dipropylene glycol</td></tr><tr><td>&nbsp;</td><td>water, 311.5 mg/L @ 25 &#176;C (est)</td></tr><tr><td>Insoluble in:</td></tr><tr><td>water</td></tr></table>
<table><tr><td>Odor Type: green</td></tr>
<tr><td>Odor Strength:<span>high ,<br />recommend smelling in a 10.00 % solution or less</span></td></tr>
<tr><td>Substantivity:<span>8 hour(s) at 100.00 %</span></td></tr>
<tr><td>Odor Description:<span>at 10.00 % in dipropylene glycol. </span><span>green aldehydic leafy cortex tart floral peely<br />Luebke, William tgsc, (1995)</span></td></tr>
<tr><td>Odor Description:<span>Sales copy of a supplier</span></td></tr>
<tr><td>H303 - May be harmful if swallowed<br />H315 - Causes skin irritation<br />H401 - Toxic to aquatic life</td></tr>
<tr><td>Recommendation for 2,4-ivy carbaldehyde usage levels up to:</td></tr><tr><td>&nbsp;</td><td> 4.0000 % in the fragrance concentrate.</td></tr>
<tr itemscope><td itemprop="alternateName">&nbsp;</td><td>acroval</td></tr><tr itemscope><td itemprop="alternateName">2,4-</td><td>dimethyl tetrahydrobenzaldehyde</td></tr></table>`;

/** The site's older page layout. */
const linalool = `<table><tr itemscope><td itemprop="name" class="prodname">linalool </td></tr>
<tr><td>CAS Number: </td><td>78-70-6</td></tr>
<tr><td>Flash Point: </td><td> 173.00&nbsp;&#176;F.&nbsp;TCC&nbsp;( 78.33 &#176;C. ) </td></tr>
<tr><td>Odor Type: </td><td>floral</td></tr><tr><td>Odor Strength: </td><td>medium</td></tr>
<tr><td>Odor Description: <br />at 100.00&nbsp;%.&nbsp;</td><td>citrus floral sweet woody</td></tr>
<tr><td>Substantivity: </td><td>12&nbsp;Hour(s)</td></tr></table>`;

test("a page is read into the material's boxes, and never gives an IFRA limit", () => {
  const s = readGoodScents(triplal, "Triplal");
  assert.equal(s.cas, "68039-49-6");
  assert.equal(s.synonym, "2,4-ivy carbaldehyde");
  assert.equal(s.fema, "4505");
  assert.equal(s.colour, "colorless to pale yellow clear liquid");
  assert.equal(s.form, "liquid");
  assert.equal(s.sg, 0.936);
  assert.equal(s.ri, 1.472);
  assert.equal(s.flashC, 66.11);
  assert.equal(s.solubility, "alcohol; dipropylene glycol");
  assert.equal(s.type, "aroma-chemical");
  assert.equal(s.family, "green");
  assert.equal(s.note, "top");
  assert.equal(s.tenacity, 8);
  assert.equal(s.impact, 8);
  assert.deepEqual(s.descriptors, ["green", "aldehydic", "leafy", "cortex", "tart", "floral", "peely"]);
  assert.match(s.description!, /^Green odour, high strength: green, aldehydic, leafy/);
  assert.doesNotMatch(JSON.stringify(s), /Luebke|Sales copy/);
  assert.match(s.usageNotes!, /Up to 4 % in the fragrance concentrate/);
  assert.match(s.usageNotes!, /10 % solution or less/);
  assert.match(s.safetyNotes!, /H315 - Causes skin irritation/);
  assert.equal(s.ifraLimit, null);
});

test("the older page layout is read too, and an allergen is recognised", () => {
  const s = readGoodScents(linalool, "Linalool");
  assert.deepEqual([s.synonym, s.cas, s.flashC, s.family, s.impact, s.tenacity], [null, "78-70-6", 78.33, "floral", 5, 12]);
  assert.deepEqual(s.descriptors, ["citrus", "floral", "sweet", "woody"]);
  assert.deepEqual(s.allergens, ["linalool"]);
});

/** Runs a search against made-up pages and records what was asked for. */
async function search(m: { name: string; synonym?: string; cas?: string }, pages: Record<string, string>, byName: string | null = null) {
  const asked: string[] = [];
  const found = await findOnGoodScents(
    { synonym: "", cas: "", ...m },
    async (p) => {
      asked.push(p);
      return pages[p] ?? "";
    },
    async () => byName,
  );
  return { found, asked };
}
const site = {
  "/allproc-1.html": ranges,
  "/allproc-9.html": row("68039-48-5", "rw1", "ivy carbaldehyde", "3,5-") + row("68039-49-6", "rw1007631", "ivy carbaldehyde", "2,4-"),
  "/data/rw1007631.html": triplal,
};

test("the material's CAS number leads to its page, without the site's search", async () => {
  const { found, asked } = await search({ name: "Triplal", cas: "68039-49-6" }, site);
  assert.deepEqual(asked, ["/allproc-1.html", "/allproc-9.html", "/data/rw1007631.html"]);
  assert.equal(found?.path, "/data/rw1007631.html");
  assert.equal(found?.suggestion.confidence, "high");
});

test("where materials share a CAS number, the name picks the page", async () => {
  const lavender = row("8000-28-0", "es1", "lavender oil") + row("8000-28-0", "ab2", "lavender absolute france") + row("8000-28-0", "es3", "lavender oil bulgaria");
  for (const [name, id] of [["Lavender EO", "es1"], ["Lavender Absolute", "ab2"], ["Lavender Oil Bulgaria", "es3"]]) {
    const { asked } = await search({ name, cas: "8000-28-0" }, { "/allproc-1.html": ranges, "/allproc-5.html": lavender });
    assert.equal(asked.at(-1), `/data/${id}.html`, name);
  }
});

test("without a CAS number it is found by name, and a page that never uses that name is doubtful", async () => {
  assert.equal((await search({ name: "Triplal" }, site, "68039-49-6")).found?.suggestion.confidence, "medium");
  assert.equal((await search({ name: "Acroval" }, site, "68039-49-6")).found?.suggestion.confidence, "medium");
  const other = await search({ name: "Green Base 27" }, site, "68039-49-6");
  assert.equal(other.found?.suggestion.confidence, "low");
  assert.match(other.found!.suggestion.notesForUser!, /does not use the name/);
});

test("a bench spelling is also tried the way data sheets write it", async () => {
  for (const [name, usual] of [["Ambrette Seed EO", "ambrette seed oil"], ["Borneol Crystal", "borneol"], ["Phenyl Ethyl Salicylate", "phenethyl salicylate"]]) {
    const tried: string[] = [];
    await findOnGoodScents({ name, synonym: "", cas: "" }, async () => "", async (n) => (tried.push(n), null));
    assert.deepEqual(tried, [name, usual]);
  }
});

test("nothing is returned when the material is not listed or the page is about another one", async () => {
  assert.equal((await search({ name: "Unknown" }, site)).found, null);
  assert.equal((await search({ name: "X", cas: "68039-69-0" }, site)).found, null);
  assert.equal((await search({ name: "Triplal", cas: "68039-49-6" }, { ...site, "/data/rw1007631.html": linalool })).found, null);
});

test("the app never uses the site's search, and the browser sends no forms there", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
  assert.doesNotMatch(read("src", "lib", "goodScents.ts"), /\/search\.php[`"']/);
  assert.match(read("next.config.ts"), /form-action 'self';/);
});
