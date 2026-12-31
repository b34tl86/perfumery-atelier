import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Lot } from "../src/lib/bottleLots";
import { lotReturns } from "../src/lib/finance";
import type { OrderFull } from "../src/lib/orders";
import { LotBack } from "../src/components/LotBack";

/* What a batch or a bottling run sold and brought back, for the owner. */
const lot = (over: Partial<Lot> = {}) => ({ kind: "batch", id: "b1", made: 10, left: 6, soldBefore: 0, unitCostAed: 60, unpriced: 0, ...over }) as Lot;
const sale = { status: "delivered", deliveredOn: "2026-12-21", discountAed: 0, items: [{ id: "i", qty: 4, unitPriceAed: 230, moves: [{ lotKind: "batch", lotId: "b1", units: 4 }] }] } as unknown as OrderFull;
const shown = (l: Lot, orders: OrderFull[]) => renderToStaticMarkup(React.createElement(LotBack, { back: lotReturns([l], orders)[l.id] }));

test("a batch with 4 of 10 sold says so, and what it brought back", () => {
  const html = shown(lot(), [sale]);
  assert.match(html.replace(/<[^>]+>/g, ""), /^4 of 10 sold, 1\.53× back$/);
  assert.match(html, /<span data-money="true">1\.53×/);
  assert.match(shown(lot({ unpriced: 1 }), [sale]), /≤ 1\.53×/);
  assert.equal(shown(lot({ unitCostAed: 0 }), [sale]).replace(/<[^>]+>/g, ""), "4 of 10 sold");
});

test("with none sold it only says how many are left", () => {
  assert.equal(shown(lot({ left: 10 }), []).replace(/<[^>]+>/g, ""), "10 left");
});

test("without returns nothing appears", () => {
  assert.equal(renderToStaticMarkup(React.createElement(LotBack, { back: undefined })), "");
});

test("only who may see Finance gets it", () => {
  for (const page of ["production", "inspired-oils"]) assert.match(readFileSync(`src/app/${page}/page.tsx`, "utf8"), /allows\(p, "finance", "view"\) \? readReturns\(\) : undefined/, page);
  for (const f of ["ProductionClient", "OilBottling"]) assert.match(readFileSync(`src/components/${f}.tsx`, "utf8"), /<LotBack[^>]* back=\{returns\?\.\[/, f);
});
