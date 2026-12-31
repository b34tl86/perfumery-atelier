import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

/* While a menu's data is read, its own shape is shown, in the view it was last left in. */
let path = "/";
const id = require.resolve("next/navigation");
require.cache[id] = { id, filename: id, loaded: true, exports: { usePathname: () => path, useRouter: () => ({}) } } as unknown as NodeJS.Module;
/* eslint-disable @typescript-eslint/no-require-imports */
const { MenuWait } = require("../src/components/MenuWait") as typeof import("../src/components/MenuWait");
const { LayoutProvider } = require("../src/components/saved-layout") as typeof import("../src/components/saved-layout");

const h = React.createElement;
const wait = (at: string, layout: Record<string, string> = {}) => {
  path = at;
  return renderToStaticMarkup(h(LayoutProvider, { value: layout, children: h(MenuWait) }));
};

test("every menu in the sidebar has a waiting screen under its own name", () => {
  const menus = [...readFileSync("src/components/Sidebar.tsx", "utf8").matchAll(/href: "(\/[^"]*)", label: "([^"]+)"/g)].map((m) => [m[1], m[2]]);
  assert.ok(menus.length >= 14);
  for (const [href, label] of [...menus, ["/accords/compare", "Compare"]]) {
    const html = wait(href);
    assert.match(html, new RegExp(`<h1[^>]*>${label}[^<]*</h1>`, "i"), href);
    assert.match(html, /role="status"/, href);
    assert.match(html, /Loading…/, href);
  }
});

test("a menu with cards waits in the view it was left in, inside one container", () => {
  const VIEWS = { "/ingredients": "materials", "/shopping": "shopping", "/inspired-oils": "oils", "/formulas": "formulas", "/accords": "accords", "/production": "production" };
  for (const [href, page] of Object.entries(VIEWS)) {
    const cards = wait(href, { [`${page}-view`]: "cards" });
    assert.match(cards, /ov-card m-section min-w-0"[\s\S]*m-toolbar[\s\S]*m-cards[\s\S]*m-lot m-bevel-raised/, href);
    assert.doesNotMatch(wait(href, { [`${page}-view`]: "list" }), /m-cards/, href);
  }
  assert.match(wait("/accords"), /m-cards/, "accords open as cards");
  assert.doesNotMatch(wait("/ingredients"), /m-cards/, "materials open as a list");
});

test("a single formula or any other page keeps the plain waiting screen", () => {
  for (const at of ["/formulas/abc", "/login"]) {
    assert.doesNotMatch(wait(at), /<h1|m-toolbar/, at);
    assert.match(wait(at), /Loading…/, at);
  }
});

test("where the cards bring a sort row, the filters wait one row taller", () => {
  for (const [href, page] of [["/ingredients", "materials"], ["/shopping", "shopping"]]) {
    const bar = (view: string) => wait(href, { [`${page}-view`]: view }).match(/m-toolbar[^>]*--phone:(\d+)px;--wide:(\d+)px/)!.slice(1).map(Number);
    assert.deepEqual(bar("cards"), bar("list").map((n) => n + 42), href);
  }
});
