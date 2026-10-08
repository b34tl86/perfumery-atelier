import assert from "node:assert/strict";
import test from "node:test";
import { MATERIAL_VIEWS, materialView } from "../src/lib/format";

test("a saved material view is used only if it is one the lists know", () => {
  for (const v of MATERIAL_VIEWS) assert.equal(materialView(v.key), v.key);
  for (const junk of ["", "everything", "WISHLIST", null, undefined, 3, {}]) {
    assert.equal(materialView(junk), "all");
  }
});
