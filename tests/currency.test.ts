import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { amount, costMoney, currencyOf, money, showMoneyIn, shownAmount, shownCode } from "../src/lib/currency";

afterEach(() => showMoneyIn("AED", 1));

test("money is shown in the chosen currency, and exports stay in AED", () => {
  assert.equal(money(36.725), "AED 36.73");
  showMoneyIn("USD", 3.6725);
  assert.equal(money(36.725), "USD 10.00");
  assert.equal(money(36725, { compact: true }), "USD 10.0k");
  assert.equal(costMoney(36.725, 1), "≥ USD 10.00");
  assert.equal(costMoney(0, 1), "—");
  assert.equal(shownAmount(36.725), "10.00");
  assert.equal(amount(36.725, 3), "36.725");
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
