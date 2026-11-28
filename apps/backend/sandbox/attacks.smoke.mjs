import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createDockerCli } from "../src/judge/docker.cli.ts";
import { createDockerSandboxDriver } from "../src/judge/docker.driver.ts";
import { createSandboxJudge } from "../src/judge/sandbox.runner.ts";
const cli = createDockerCli();
const cases = [
  { id: "network", verdicts: ["AC"], answer: "blocked" },
  { id: "cpu", verdicts: ["TLE"], cause: "cpu" },
  { id: "wall", verdicts: ["TLE"] },
  { id: "memory", verdicts: ["MLE", "RE"] },
  { id: "process", verdicts: ["AC"], answer: "blocked" },
  { id: "output", verdicts: ["RE"], cause: "output" },
  { id: "nonroot", verdicts: ["AC"], answer: "blocked" },
  { id: "host", verdicts: ["AC"], answer: "blocked" },
  { id: "secrets", verdicts: ["AC"], answer: "blocked" },
];
for (const attack of cases)
  test(`sandbox minimum: ${attack.id}`, async () => {
    const source = await readFile(
      new URL(`./attacks/${attack.id}.cpp`, import.meta.url),
      "utf8",
    );
    const driver = createDockerSandboxDriver(cli);
    const imageId = await driver.resolveImage("leetkob-judge:cpp17");
    const policies = [];
    let stopCause;
    const tracked = {
      ...driver,
      async create(p, signal) {
        policies.push(p);
        await driver.create(p, signal);
        const inspected = await cli([
          "container",
          "inspect",
          "--format",
          "{{json .HostConfig}}",
          p.name,
        ]);
        assert.equal(inspected.exitCode, 0);
        const actual = JSON.parse(inspected.stdout.toString());
        assert.equal(actual.NetworkMode, "none");
        assert.equal(actual.Privileged, false);
        assert.equal(actual.Memory, p.memoryLimitMb * 1024 * 1024);
        assert.equal(actual.MemorySwap, actual.Memory);
        assert.equal(actual.PidsLimit, 16);
        assert.deepEqual(actual.Binds ?? [], []);
      },
      async run(...args) {
        const value = await driver.run(...args);
        stopCause = value.stopCause;
        return value;
      },
    };
    try {
      const result = await createSandboxJudge(tracked, imageId)(
        {
          submissionId: `sub-${"a".repeat(32)}`,
          source,
          language: "cpp17",
          limits: { cpuTimeSeconds: 1, memoryLimitMb: 64 },
          tests: [
            { position: 1, input: "", expectedOutput: attack.answer ?? "" },
          ],
        },
        new AbortController().signal,
      );
      assert.ok(
        attack.verdicts.includes(result.verdict),
        `${attack.id}: unexpected verdict ${result.verdict}`,
      );
      if (attack.cause) assert.equal(stopCause, attack.cause);
      assert.equal(result.tests.length, 1);
    } finally {
      for (const p of policies) {
        await driver.remove(p.name);
        const remaining = await cli([
          "container",
          "ls",
          "--all",
          "--filter",
          `name=^/${p.name}$`,
          "--format",
          "{{.ID}}",
        ]);
        assert.equal(remaining.exitCode, 0);
        assert.equal(remaining.stdout.length, 0);
      }
    }
  });
