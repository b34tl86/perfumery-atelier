import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { exportAmount, rateNote, shownCode, showMoneyIn } from "../src/lib/currency";
import { readMaterials } from "../src/lib/importMaterials";
import { readOils } from "../src/lib/importOils";

afterEach(() => showMoneyIn("AED", 1));

const oils = [{ id: "o1", name: "Elysium", supplier: "Luzi", quantity: 100, price: 75.55 }, { id: "o2", name: "Aventus", supplier: "Luzi", quantity: 50, price: 0.4 }];
const now = { code: "USD", aedPerUnit: 3.7 };

test("an oil export in another currency comes back unchanged, even after the rate moved", () => {
  showMoneyIn("USD", 3.6725010466627985);
  const file = [`Oil,Supplier,Batch ml,Total paid ${shownCode()}${rateNote()},Cost/ml ${shownCode()}`, ...oils.map((o) => `${o.name},${o.supplier},${o.quantity},${exportAmount(o.price)},1`)].join("\n");
  for (const shown of [now, { code: "AED", aedPerUnit: 1 }, { code: "EUR", aedPerUnit: 4 }]) {
    const back = readOils(file, oils, [], shown);
    assert.deepEqual([back.rows, back.unchanged, back.skipped, back.unknownColumns], [[], 2, [], []]);
  }
  const { rows } = readOils(file.replace("20.57", "30"), oils, [], now);
  assert.equal(rows.length, 1);
  assert.ok(Math.abs(rows[0].set.price! - 30 * 3.6725) < 0.001, "an edited price is converted at the file's own rate");
});

test("an oil price is in the currency its heading or cell names, else the one on screen", () => {
  const price = (heading: string, cell: string, shown = now) => readOils(`Oil,Batch ml,${heading}\nNew,10,${cell}`, [], [], shown);
  assert.equal(price("Price", "10").rows[0].set.price, 37);
  assert.equal(price("Total paid AED", "10").rows[0].set.price, 10);
  assert.equal(price("Price", "AED 10").rows[0].set.price, 10);
  assert.equal(price("Price USD", "10 USD").rows[0].set.price, 37);
  assert.match(price("Price EUR", "10").skipped[0].reason, /prices are in EUR/);
  assert.match(price("Price", "EUR 10").skipped[0].reason, /not a price in USD/);
});

test("a material export in another currency comes back with the exact saved price", () => {
  const library = [{ id: "m1", name: "Iso E Super", pricePerG: 0.4212345 }];
  const read = (text: string) => readMaterials(text, library, "owned", { USD: 3.7, KWD: 12 }).rows[0];
  for (const [code, rate] of [["USD", 3.6725], ["KWD", 11.95], ["AED", 1]] as const) {
    showMoneyIn(code, rate);
    const row = read(`Material,${shownCode()}/g${rateNote()}\nIso E Super,${exportAmount(0.4212345, { fine: true })}`);
    assert.equal(row.pricePerG, 0.4212345, code);
  }
  assert.ok(Math.abs(read("Material,USD/g\nIso E Super,1").pricePerG - 3.7) < 1e-9);
  assert.equal(read("Material,AED/g\nIso E Super,0.5").pricePerG, 0.5);
  assert.ok(Math.abs(read("Material,Price per gram KWD\nIso E Super,1").pricePerG - 12) < 1e-9);
});
