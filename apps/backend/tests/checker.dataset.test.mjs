import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { loadDataset } from "../src/checker/dataset.ts";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "leetkob-dataset-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "problems", "new-problem"), { recursive: true });
  await mkdir(join(root, "solutions", "new-problem"), { recursive: true });
  const write = (name, value) => writeFile(join(root, name), value);
  await write(
    "problems/new-problem/statement.md",
    "A previously unseen problem.",
  );
  await write(
    "problems/new-problem/constraints.json",
    JSON.stringify([{ id: "X", text: "Use recursion.", deduction: 2 }]),
  );
  await write("solutions/new-problem/s01.cpp", "int main(){}\r\n");
  return { root, write };
}
test("dataset discovery needs no labels, tests or known problem ids", async (t) => {
  const { root, write } = await fixture(t);
  const first = await loadDataset(root);
  await write("labels.jsonl", "THIS IS NOT A LABEL FILE");
  assert.deepEqual(await loadDataset(root), first);
  assert.equal(first[0].solution, "new-problem/s01");
  assert.equal(first[0].source, "int main(){}\r\n");
  assert.deepEqual(first[0].constraints, [
    { constraintId: "X", text: "Use recursion." },
  ]);
});
for (const [name, file, value] of [
  ["bad JSON", "problems/new-problem/constraints.json", "oops"],
  ["empty constraints", "problems/new-problem/constraints.json", "[]"],
  [
    "duplicate ids",
    "problems/new-problem/constraints.json",
    JSON.stringify(Array(2).fill({ id: "X", text: "x", deduction: 1 })),
  ],
  ["oversized source", "solutions/new-problem/s01.cpp", "x".repeat(65537)],
  ["invalid UTF-8", "solutions/new-problem/s01.cpp", Buffer.from([255])],
  ["NUL", "solutions/new-problem/s01.cpp", "int\0main(){}"],
])
  test(`dataset rejects ${name}`, async (t) => {
    const { root, write } = await fixture(t);
    await write(file, value);
    await assert.rejects(loadDataset(root), /Invalid checker dataset/);
  });
test("official exported scorer and labels retain the rubric hashes", async () => {
  const root = new URL("../../../eval/official/", import.meta.url);
  for (const [name, hash] of [
    [
      "eval.mjs",
      "c836edd8713521bbbd3c9c8299b5f0893cdbac0efab2209d6ae4397234516aa7",
    ],
    [
      "labels.jsonl",
      "262cda7b0ef5612e192cd6197e1df31a4e8af52c8da0ccceeb75f2b1e56ca47f",
    ],
  ])
    assert.equal(
      createHash("sha256")
        .update(await readFile(new URL(name, root)))
        .digest("hex"),
      hash,
    );
  const cases = await loadDataset(fileURLToPath(root));
  assert.equal(cases.length, 47);
  assert.equal(
    cases.reduce((n, c) => n + c.constraints.length, 0),
    102,
  );
});
test("every official dataset file retains its upstream byte hash", async () => {
  const root = new URL("../../../eval/official/", import.meta.url);
  const manifest = JSON.parse(
    await readFile(new URL("../official.sha256.json", root), "utf8"),
  );
  for (const [name, hash] of Object.entries(manifest))
    assert.equal(
      createHash("sha256")
        .update(await readFile(new URL(name, root)))
        .digest("hex"),
      hash,
      name,
    );
});
