import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  writeFile,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  outputPaths,
  writeDatasetOutput,
} from "../src/checker/dataset.output.ts";

const result = {
  predictions: [
    { solution: "p/s01", constraint: "C", verdict: "pass", evidence: [] },
  ],
  calls: [],
  report: { modelOff: true },
};
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "leetkob-output-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const data = join(root, "data");
  await mkdir(data);
  const paths = await outputPaths(data, join(root, "predictions.jsonl"));
  return { root, data, paths };
}
test("output is valid JSONL with an empty model-off call log", async (t) => {
  const { paths } = await setup(t);
  await writeDatasetOutput(paths, result, new AbortController().signal);
  assert.deepEqual(
    JSON.parse(await readFile(paths[0], "utf8")),
    result.predictions[0],
  );
  assert.equal(await readFile(paths[1], "utf8"), "");
  assert.deepEqual(JSON.parse(await readFile(paths[2], "utf8")), result.report);
});
test("existing sidecar or predictions are preserved and partial output removed", async (t) => {
  const { root, paths } = await setup(t);
  for (const path of paths) {
    await writeFile(path, "preserve");
    await assert.rejects(
      writeDatasetOutput(paths, result, new AbortController().signal),
    );
    assert.equal(await readFile(path, "utf8"), "preserve");
    assert.equal(
      (await readdir(root)).filter((p) => p.includes(".tmp")).length,
      0,
    );
    for (const other of paths)
      if (other !== path) await assert.rejects(readFile(other));
    await rm(path);
  }
});
test("output cannot modify the dataset and cancellation publishes nothing", async (t) => {
  const { data, paths } = await setup(t);
  await assert.rejects(outputPaths(data, join(data, "labels.jsonl")));
  await assert.rejects(outputPaths(data, join(data, "..still-inside.jsonl")));
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(writeDatasetOutput(paths, result, stop.signal));
  for (const path of paths) await assert.rejects(readFile(path));
});
test("preflight rejects existing output before checking can spend calls", async (t) => {
  const { data, paths } = await setup(t);
  await writeFile(paths[1], "existing-call-log");
  await assert.rejects(outputPaths(data, paths[0]), /already exists/);
});
