import assert from "node:assert/strict";
import { test } from "node:test";
import { createHardRuleChecker } from "../src/checker/hard-rules.service.ts";
const image = `sha256:${"a".repeat(64)}`;
const ban = [{ constraintId: "C1", text: "Do not use `std::sort`." }];
function fixture(override = {}) {
  const calls = [];
  const driver = {
    async create(p) {
      calls.push(["create", p]);
    },
    async analyze(p, source) {
      calls.push(["analyze", p, source]);
      return { references: [], includes: [], uncertainCalls: false };
    },
    async remove(name) {
      calls.push(["remove", name]);
    },
    ...override,
  };
  return { calls, check: createHardRuleChecker(driver, image) };
}
test("semantic-only checks allocate no sandbox", async () => {
  const f = fixture();
  assert.deepEqual(
    await f.check(
      "int main(){}",
      [{ constraintId: "C1", text: "Use recursion." }],
      new AbortController().signal,
    ),
    { decisions: [], semantic: ["C1"] },
  );
  assert.deepEqual(f.calls, []);
});
test("fresh canonical compile policy and finally cleanup surround analysis", async () => {
  const f = fixture();
  const result = await f.check(
    "int main(){}",
    ban,
    new AbortController().signal,
  );
  assert.equal(result.decisions[0].verdict, "pass");
  assert.deepEqual(
    f.calls.map((c) => c[0]),
    ["create", "analyze", "remove"],
  );
  assert.equal(f.calls[0][1].stage, "compile");
  assert.equal(f.calls[0][1].memoryLimitMb, 512);
  assert.equal(f.calls[2][1], f.calls[0][1].name);
});
test("analysis failure becomes unsure but infrastructure/cleanup errors propagate", async () => {
  const f = fixture({ analyze: async () => undefined });
  assert.equal(
    (await f.check("int main(){}", ban, new AbortController().signal))
      .decisions[0].verdict,
    "unsure",
  );
  const broken = fixture({
    analyze: async () => {
      throw Error("infrastructure");
    },
  });
  await assert.rejects(
    broken.check("int main(){}", ban, new AbortController().signal),
    /infrastructure/,
  );
  assert.equal(broken.calls.at(-1)[0], "remove");
  await assert.rejects(
    fixture({
      remove: async () => {
        throw Error("cleanup");
      },
    }).check("int main(){}", ban, new AbortController().signal),
    /cleanup/,
  );
});
test("external abort never produces a constraint verdict", async () => {
  const controller = new AbortController();
  const f = fixture({
    analyze: async () => {
      controller.abort();
    },
  });
  await assert.rejects(f.check("int main(){}", ban, controller.signal), {
    name: "AbortError",
  });
  assert.equal(f.calls.at(-1)[0], "remove");
});
