import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BenchDashboard } from "../src/components/BenchDashboard";
import { BenchPrefsProvider } from "../src/components/bench-prefs";
import { DEFAULT_BENCH_PREFS } from "../src/lib/benchPrefs";
import type { BatchReminder } from "../src/lib/batchReady";
import { ALL_FULL, parsePermissions, type Permissions } from "../src/lib/permissions";

const only = (...m: string[]) => parsePermissions(Object.fromEntries(m.map((k) => [k, "view"])));
const mat = (id: string, name: string, stockG: number) => ({
  id, name, stockG, family: "citrus", note: "top", owned: true, archived: false, deletedAt: null, reorderG: 15, pricePerG: 1, dilution: 100, cas: null, maker: null, expiryDate: null, ifraLimit: null, suppliers: [],
});

/** The Needs you card, with one material out of stock that has a twin on the shelf, used in one formula. */
function needsYou(p: Permissions, lots: BatchReminder[] = []): string {
  const shelf = [mat("out", "Bergamot", 0), mat("twin", "Berga-mot", 40)];
  const formula = { id: "f", name: "Cologne", version: 1, status: "trial", concentration: 20, deletedAt: null, updatedAt: new Date(0), components: [{ kind: "ingredient", refId: "out", parts: 1, dilution: 100 }] };
  const props = {
    permissions: p, ingredients: shelf, accords: [], formulas: p.formulas === "none" ? [] : [formula], low: [shelf[0]],
    alcoholPricePerG: 0, lowStockFloorG: 0, retestWindowDays: 0, events: [], lots,
  } as unknown as React.ComponentProps<typeof BenchDashboard>;
  // eslint-disable-next-line react/no-children-prop -- the provider's children are a required prop
  const html = renderToStaticMarkup(React.createElement(BenchPrefsProvider, { value: DEFAULT_BENCH_PREFS, permissions: p, children: React.createElement(BenchDashboard, props) }));
  const start = html.indexOf('aria-labelledby="needs-you"');
  assert.ok(start > 0);
  return html.slice(html.lastIndexOf('class="m-insight', start), html.indexOf("</section>", start));
}

test("the similar material is a link only for somebody who may open Materials", () => {
  for (const p of [ALL_FULL, only("shopping", "materials")]) assert.match(needsYou(p), /<a[^>]*href="\/ingredients\?open=twin"[^>]*>Berga-mot<\/a>/);
  const html = needsYou(only("shopping"));
  assert.match(html, /You have 40\.0 g of <span[^>]*>Berga-mot<\/span>/);
  assert.ok(!html.includes("/ingredients"));
});

test("the level a material needs is said once", () => {
  const alone = needsYou(only("shopping"));
  assert.match(alone, /0 g left, needs 15 g/);
  assert.ok(!alone.includes("reorder at"));
  assert.match(needsYou(ALL_FULL), /Citrus · used in Cologne/, "with formulas the line stays as it was");
});

test("a batch to bottle is listed, also for somebody with Production alone", () => {
  const lots = [{ id: "b1", code: "2026-10", name: "Rose", ready: "2026-12-20", days: -9 }, { id: "b2", code: "2026-11", name: "Iris", ready: "2027-01-01", days: 1 }];
  const html = needsYou(only("production"), lots);
  assert.match(html, /href="\/production#batch-b1"/);
  assert.match(html, /Ready to bottle[\s\S]*Rose[\s\S]*Batch 2026-10 · ready since 2026-12-20/);
  assert.match(html, /Ready in 1 day<[\s\S]*Iris/);
  assert.match(needsYou(only("production")), /No batch is waiting to be bottled/);
});

test("a long list comes three to a page", () => {
  const lots = [1, 2, 3, 4].map((n) => ({ id: `b${n}`, code: `B-${n}`, name: `P${n}`, ready: "2026-12-20", days: -9 }));
  const html = needsYou(only("production"), lots);
  assert.match(html, /Page 1 of 2/);
  assert.ok(html.includes("B-3") && !html.includes("B-4"));
  assert.ok(!needsYou(only("production"), lots.slice(0, 3)).includes("Page 1"), "one page needs no buttons");
});
