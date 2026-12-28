import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { CURRENCIES, FALLBACK_RATES, PLAIN_LOOK, amount, boxFigure, costMoney, currencyOf, exportAmount, fromShown, hasMoney, headingMoney, lookOf, lookText, money, rateNote, showMoneyIn, shownAmount, shownCode } from "../src/lib/currency";

afterEach(() => showMoneyIn("AED", 1));

test("money is shown, exported and typed in the chosen currency", () => {
  assert.equal(money(36.725), "AED 36.73");
  assert.equal(exportAmount(36.725), amount(36.725));
  showMoneyIn("USD", 3.6725);
  assert.equal(money(36.725), "USD 10.00");
  assert.equal(money(36725, { compact: true }), "USD 10.0k");
  assert.equal(costMoney(36.725, 1), "≥ USD 10.00");
  assert.equal(costMoney(0, 1), "—");
  assert.equal(shownAmount(36.725), "10.00");
  assert.equal(exportAmount(36.725), "10.00");
  assert.equal(exportAmount(0.036725, { fine: true }), "0.0100");
  assert.equal(fromShown(10), 36.725);
  assert.equal(boxFigure(0.012), "0.003268");
  assert.equal(boxFigure(75), "20.42");
  assert.equal(amount(36.725, 3), "36.725");
  showMoneyIn("AED", 1);
  assert.equal(money(36.725), "AED 36.73", "back in AED the figures are the same");
  assert.equal(boxFigure(0.012), "0.012");
});

test("a past batch is converted at the rate of its own day", () => {
  showMoneyIn("USD", 4);
  assert.equal(money(40, { rates: { USD: 2 } }), "USD 20.00");
  assert.equal(exportAmount(40, { rates: { USD: 2 } }), "20.00");
  assert.equal(money(40, { rates: { EUR: 2 } }), "USD 10.00", "a currency that day had no rate for uses today's");
});

test("each currency keeps its own decimals, and a small price never reads as free", () => {
  showMoneyIn("KWD", 10);
  assert.equal(money(12.345), "KWD 1.235");
  showMoneyIn("JPY", 0.025);
  assert.equal(money(25), "JPY 1,000");
  assert.equal(money(0.01), "JPY 0.40");
  assert.equal(money(0), "JPY 0");
});

test("the look: symbol or code, before or after, decimals", () => {
  const look = (v: string) => showMoneyIn("USD", 1, lookOf(v));
  look("symbol.before.auto");
  assert.equal(money(5), "$5.00");
  look("symbol.after.0");
  assert.equal(money(5), "5 $");
  look("code.after.3");
  assert.equal(money(5), "5.000 USD");
  showMoneyIn("SAR", 1, lookOf("symbol.before.auto"));
  assert.equal(money(5), "SR 5.00");
  for (const v of [undefined, "", "symbol", "code.before.9", "<b>"]) assert.deepEqual(lookOf(v), PLAIN_LOOK);
  assert.deepEqual(lookOf(lookText({ symbol: true, after: true, decimals: 0 })), { symbol: true, after: true, decimals: 0 });
});

test("privacy mode finds an amount in every currency and every look", () => {
  for (const { code } of CURRENCIES)
    for (const symbol of [true, false])
      for (const after of [true, false]) {
        showMoneyIn(code, FALLBACK_RATES[code], { symbol, after, decimals: null });
        for (const text of [money(1234), money(-3), money(0.02), costMoney(5, 1), `Paid ${money(12)}/g`, money(1e6, { compact: true })]) assert.ok(hasMoney(text), text);
      }
  showMoneyIn("AED", 1);
  assert.ok(hasMoney("entered as USD 12.00"), "a price in a currency that is not the one on screen");
  for (const text of ["Iso E Super", "12.5 g", "18.0%", "2026-12-28", "Day 0 / 42", "SR 5"]) assert.ok(!hasMoney(text), text);
});

test("an exported heading says its currency and rate, and is read back", () => {
  showMoneyIn("USD", 3.6725010466627985);
  assert.deepEqual(headingMoney(`Total paid USD${rateNote()}`), { label: "Total paid", code: "USD", rate: 3.67250105 });
  assert.deepEqual(headingMoney("AED/g"), { label: "/g", code: "AED", rate: null });
  assert.deepEqual(headingMoney("Description"), { label: "Description", code: null, rate: null });
});

test("every currency has a rate to fall back on", () => {
  for (const { code } of CURRENCIES) assert.ok(FALLBACK_RATES[code] > 0, code);
});

test("an unknown currency or a bad rate falls back to AED, never a wrong figure", () => {
  for (const [code, rate] of [["XXX", 2], ["USD", 0], ["USD", NaN], ["USD", undefined], ["AED", 5]] as [string, number][]) {
    showMoneyIn(code, rate);
    assert.equal(shownCode(), "AED");
    assert.equal(money(5), "AED 5.00");
  }
  assert.equal(currencyOf("<b>"), "AED");
  assert.equal(currencyOf("EUR"), "EUR");
});
