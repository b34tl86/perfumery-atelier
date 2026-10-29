import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as ui from "../src/components/ui";

const h = React.createElement;
const source = (file: string) => fs.readFileSync(path.join(__dirname, "..", "src", "components", file), "utf8");

describe("Shared building blocks", () => {
  it("PageHeader gives a page one main heading, its count, and its actions", () => {
    const PageHeader = (ui as Record<string, unknown>).PageHeader as React.FC<Record<string, unknown>>;
    assert.equal(typeof PageHeader, "function", "ui must export PageHeader");
    const html = renderToStaticMarkup(
      h(PageHeader, { title: "Materials", meta: "360 of 538", actions: h("button", null, "New material") }),
    );
    assert.equal(html.match(/<h1/g)?.length, 1, "exactly one h1");
    assert.match(html, /<h1[^>]*>Materials<\/h1>/);
    assert.ok(html.includes("360 of 538"), "shows the count beside the title");
    assert.ok(html.includes("New material"), "renders the actions");
    assert.ok(!renderToStaticMarkup(h(PageHeader, { title: "Feeds" })).includes("undefined"));
  });

  it("Button has one height per size, whatever the variant", () => {
    const md = (variant: string) => renderToStaticMarkup(h(ui.Button, { variant, size: "md" } as never, "Go"));
    const sm = (variant: string) => renderToStaticMarkup(h(ui.Button, { variant, size: "sm" } as never, "Go"));
    for (const v of ["default", "primary", "danger"]) {
      assert.ok(md(v).includes("px-3 py-1.5 text-xs"), `${v} md shares the md size`);
      assert.ok(sm(v).includes("px-2 py-1 text-[12px]"), `${v} sm shares the sm size`);
    }
    assert.ok(md("primary").includes("bg-jade"), "primary keeps its colour at md");
  });

  it("Button without a size renders exactly as it did before", () => {
    assert.ok(renderToStaticMarkup(h(ui.Button, { variant: "primary" }, "Go")).includes("px-4 py-2 text-sm"));
    assert.ok(renderToStaticMarkup(h(ui.Button, null, "Go")).includes("px-3 py-1.5 text-xs font-medium"));
  });

  it("a sortable column header reads like the others and says how it is sorted", () => {
    const row = (props: Record<string, unknown>) =>
      renderToStaticMarkup(h("table", null, h("thead", null, h("tr", null, h(ui.SortTh as never, props, "Stock")))));
    const active = row({ k: "stock", sort: "stock", desc: true, onSort: () => {} });
    assert.ok(!active.includes("uppercase"), "no capitals: plain headers are sentence case too");
    assert.ok(active.includes('aria-sort="descending"'));
    assert.ok(row({ k: "stock", sort: "stock", desc: false, onSort: () => {} }).includes('aria-sort="ascending"'));
    assert.ok(!row({ k: "stock", sort: "name", desc: false, onSort: () => {} }).includes("aria-sort"));
  });

  it("every list and tool page opens with the shared page header and has no text under 11px", () => {
    const root = path.join(__dirname, "..", "src");
    const pages = [
      "components/LibraryClient.tsx",
      "components/ProductionClient.tsx",
      "components/InspiredOilsClient.tsx",
      "components/FeedsClient.tsx",
      "components/ImportClient.tsx",
      "components/CompareClient.tsx",
      "components/SettingsClient.tsx",
      "app/evaluations/page.tsx",
    ];
    for (const file of pages) {
      const src = fs.readFileSync(path.join(root, file), "utf8");
      assert.ok(src.includes("<PageHeader"), `${file} uses PageHeader`);
      assert.ok(!/<h1\b/.test(src), `${file} leaves the h1 to PageHeader`);
      assert.ok(!/text-\[(9|10)px\]/.test(src), `${file} has no text under 11px`);
    }
    const library = source("LibraryClient.tsx");
    // IFRA is an acronym and stays as it is written; ordinary words do not shout.
    const shouted = [...library.matchAll(/>([A-Z]{4,}[A-Z /%]*)<\/(?:SortTh|Th)>/g)].map((m) => m[1]).filter((t) => t !== "IFRA");
    assert.deepEqual(shouted, [], "the formula library's column headers are not typed in capitals");
  });

  it("Materials and Shopping are built from the shared blocks", () => {
    const materials = source("IngredientsClient.tsx");
    const shopping = source("ShoppingClient.tsx");
    for (const [name, src] of [["Materials", materials], ["Shopping", shopping]] as const) {
      assert.ok(src.includes("<PageHeader"), `${name} uses PageHeader`);
      assert.ok(!/text-\[(9|10)px\]/.test(src), `${name} has no text under 11px`);
    }
    assert.ok(!/function SortTh\b/.test(materials), "Materials uses the shared SortTh, not its own copy");
  });
});
