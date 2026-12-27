import assert from "node:assert/strict";
import test from "node:test";
import { leftOf, lookalike } from "../src/lib/lookalike";

const mat = (name: string, over: Partial<{ cas: string | null; owned: boolean; stockG: number; archived: boolean; deletedAt: Date | null }> = {}) => ({
  id: name, name, cas: null, owned: true, stockG: 10, archived: false, deletedAt: null, ...over,
});
const found = (name: string, cas: string | null, ...shelf: ReturnType<typeof mat>[]) => {
  const self = mat(name, { cas, stockG: 0 });
  return lookalike(self, [self, ...shelf])?.match.name;
};

test("the same name written another way is found", () => {
  assert.equal(found("Bicyclononalactone", null, mat("BiCyclo Nonalactone", { cas: "4430-31-3" })), "BiCyclo Nonalactone");
  assert.equal(found("Terpineol", "98-55-5", mat("Terpineol 98% Extra Pure")), "Terpineol 98% Extra Pure");
  assert.equal(found("Vetiver", null, mat("Vetiver Essential Oil")), "Vetiver Essential Oil");
});

test("another material, or a dilution of it, is not the same", () => {
  assert.equal(found("Methyl Anthranilate", "134-20-3", mat("Dimethyl Anthranilate", { cas: "85-91-6" })), undefined);
  assert.equal(found("Opoponax Resinoid", null, mat("Opoponax Resinoid 50% in DPG")), undefined);
  assert.equal(found("Oil", null, mat("Essential Oil")), undefined, "nothing left to compare");
});

test("the same CAS counts only when it is a real one", () => {
  assert.equal(found("Norlimbanol Dextro", "70788-30-6", mat("Norlimbanol", { cas: "70788-30-6" })), "Norlimbanol");
  for (const cas of ["Mixture", "Proprietary", "N/A", "", "70788-30-7"])
    assert.equal(found("Castoreum Synthetic", cas, mat("Tonkarome", { cas })), undefined, cas);
});

test("it says whether the name or only the CAS number is the same", () => {
  const self = mat("Javanol", { cas: "198404-98-7", stockG: 0 });
  assert.equal(lookalike(self, [mat("JAVANOL", { cas: "198404-98-7" })])?.by, "name");
  assert.equal(lookalike(self, [mat("Other", { cas: "198404-98-7" })])?.by, "cas");
});

test("only what is on the shelf is offered: the same name first, then the most stock", () => {
  for (const over of [{ stockG: 0 }, { owned: false }, { archived: true }, { deletedAt: new Date() }])
    assert.equal(found("Javanol", null, mat("JAVANOL", over)), undefined);
  assert.equal(found("Norlimbanol Dextro", "70788-30-6", mat("Fixamber", { cas: "70788-30-6", stockG: 15 }), mat("Norlimbanol", { cas: "70788-30-6", stockG: 50 })), "Norlimbanol");
  assert.equal(found("Javanol", "198404-98-7", mat("Other", { cas: "198404-98-7", stockG: 90 }), mat("Java-nol", { stockG: 5 })), "Java-nol");
});

test("what is left never reads as the level it is under", () => {
  assert.deepEqual([[5, 15], [4.826, 15], [0, 15], [0, 0], [9.9565, 10], [9.9913, 10], [9.99565, 10], [9.99999, 10]].map(([g, l]) => leftOf(g, l)),
    ["5", "4.8", "0", "0", "9.96", "9.99", "9.996", "9.999"]);
});
