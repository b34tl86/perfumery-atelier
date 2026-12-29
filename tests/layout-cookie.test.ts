import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LayoutProvider } from "../src/components/saved-layout";
import { useShowCount } from "../src/components/show-count";
import { LIST_VIEWS, useCompactRows, useLastView } from "../src/components/compact-rows-store";
import { useCollapsed } from "../src/components/nav-store";
import { fromLayout, layoutText, readLayout } from "../src/lib/layoutCookie";

/** What the server draws with this cookie. */
const drawn = (cookie: string | undefined) => {
  const Probe = () => [useShowCount("materials"), useLastView("oils", LIST_VIEWS, "list")[0], useCompactRows("oils", false)[0], useCollapsed()].join();
  // eslint-disable-next-line react/no-children-prop -- the provider's children are a required prop
  return renderToStaticMarkup(React.createElement(LayoutProvider, { value: readLayout(cookie), children: React.createElement(Probe) }));
};

test("the server draws the page with this device's own choices", () => {
  const cookie = layoutText([["atelier:bench-materials-count", "7"], ["atelier:oils-view", "cards"], ["atelier:oils-compact-rows", "1"], ["atelier:sidebar-collapsed", "1"]]);
  assert.equal(drawn(cookie), "7,cards,true,true");
  assert.equal(drawn(undefined), "10,list,false,false");
  assert.equal(drawn("bench-materials-count=-4&oils-view=%3Cb%3E&sidebar-collapsed=x"), "10,list,false,false", "an edited cookie is checked");
});

test("only layout choices are copied to the cookie", () => {
  const text = layoutText([["privacy_mode", "true"], ["atelier:weigh:abc", "{}"], ["costQty", "5"], ["atelier:bench-view", "bars"]]);
  assert.equal(text, "bench-view=bars");
  assert.equal(fromLayout(readLayout(text), "atelier:bench-view"), "bars");
});
