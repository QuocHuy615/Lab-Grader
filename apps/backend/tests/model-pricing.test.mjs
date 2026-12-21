import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateCkeyCallVnd } from "../src/checker/model-pricing.ts";

const model = "thanhnhan9023/gemini-3.8-flash-high";

test("CKEY pricing applies the minimum to each call", () => {
  assert.equal(estimateCkeyCallVnd(model, 855, 203), 26);
  assert.equal(estimateCkeyCallVnd(model, 50000, 1000), 27.3);
});

test("missing usage and unpriced models have unknown cost", () => {
  assert.equal(estimateCkeyCallVnd(model, null, 10), undefined);
  assert.equal(estimateCkeyCallVnd("other/model", 855, 203), undefined);
});
