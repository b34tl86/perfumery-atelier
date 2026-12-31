import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { houseToday } from "../src/lib/orders";

test("the day is the one in the UAE, not the one in London", () => {
  assert.equal(houseToday(new Date("2027-01-31T21:30:00Z")), "2027-02-01");
  assert.equal(houseToday(new Date("2027-01-31T19:30:00Z")), "2027-01-31");
  for (const f of ["components/OrdersClient.tsx", "app/actions/orders.ts"]) {
    const src = fs.readFileSync(path.join(__dirname, "../src", f), "utf8");
    assert.match(src, /houseToday\(\)/, f);
    assert.doesNotMatch(src, /toISOString/, f);
  }
});

test("nothing uses Map.groupBy, which iPhones before iOS 17.4 do not have", () => {
  const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  assert.deepEqual(walk(path.join(__dirname, "../src")).filter((f) => /\.tsx?$/.test(f) && /(Map|Object)\.groupBy\(/.test(fs.readFileSync(f, "utf8"))), []);
});
