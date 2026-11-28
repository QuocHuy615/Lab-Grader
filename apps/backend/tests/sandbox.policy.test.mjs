import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createSandboxPolicy,
  compileCommand,
} from "../src/judge/sandbox.policy.ts";
import {
  compareOutput,
  mapRunVerdict,
  readCompiledArtifact,
} from "../src/judge/sandbox.verdict.ts";

const imageId = `sha256:${"a".repeat(64)}`;
const limits = { cpuTimeSeconds: 2, memoryLimitMb: 128 };
test("runtime policy fixes safety flags and uses an immutable image ID", () => {
  const policy = createSandboxPolicy(imageId, "run", limits);
  assert.match(policy.name, /^leetkob-sandbox-[a-f0-9-]{36}$/);
  assert.equal(policy.cpuTimeSeconds, 2);
  assert.equal(policy.wallTimeMs, 6000);
  assert.equal(policy.outputLimitBytes, 1048576);
  const args = policy.createArgs;
  for (const [flag, value] of [
    ["--network", "none"],
    ["--user", "65532:65532"],
    ["--memory", "128m"],
    ["--memory-swap", "128m"],
    ["--pids-limit", "16"],
    ["--cap-drop", "ALL"],
    ["--security-opt", "no-new-privileges=true"],
    ["--cpus", "1"],
  ])
    assert.equal(args[args.indexOf(flag) + 1], value);
  assert.ok(args.includes("--read-only"));
  assert.equal(
    args[args.indexOf("--tmpfs") + 1],
    "/work:rw,exec,nosuid,nodev,size=64m,mode=0700,uid=65532,gid=65532",
  );
  assert.deepEqual(args.slice(-3), [imageId, "sleep", "infinity"]);
  for (const forbidden of [
    "--privileged",
    "--env",
    "--env-file",
    "--mount",
    "--volume",
    "-v",
    "--pid",
    "--ipc",
    "--publish",
  ])
    assert.ok(!args.includes(forbidden));
  assert.ok(Object.isFrozen(policy));
  assert.ok(Object.isFrozen(args));
});
test("compile policy has fixed compiler, CPU/wall/memory/output bounds", () => {
  const policy = createSandboxPolicy(imageId, "compile", limits);
  assert.equal(policy.memoryLimitMb, 512);
  assert.equal(policy.cpuTimeSeconds, 10);
  assert.equal(policy.wallTimeMs, 10000);
  assert.equal(policy.outputLimitBytes, 262144);
  assert.deepEqual(compileCommand, [
    "g++",
    "-std=c++17",
    "-O2",
    "-x",
    "c++",
    "-",
    "-o",
    "/work/main",
  ]);
  assert.notEqual(
    policy.name,
    createSandboxPolicy(imageId, "compile", limits).name,
  );
});
for (const value of ["leetkob-judge:cpp17", "sha256:bad", `${imageId}; whoami`])
  test(`rejects mutable/invalid image ${value}`, () =>
    assert.throws(() => createSandboxPolicy(value, "run", limits), /image/));
for (const badLimits of [
  { cpuTimeSeconds: 0, memoryLimitMb: 128 },
  { cpuTimeSeconds: 6, memoryLimitMb: 128 },
  { cpuTimeSeconds: 1.5, memoryLimitMb: 128 },
  { cpuTimeSeconds: 1, memoryLimitMb: 63 },
  { cpuTimeSeconds: 1, memoryLimitMb: 513 },
  { cpuTimeSeconds: 1, memoryLimitMb: NaN },
])
  test(`rejects invalid limits ${JSON.stringify(badLimits)}`, () =>
    assert.throws(
      () => createSandboxPolicy(imageId, "run", badLimits),
      /limits/,
    ));
test("invalid stage is rejected", () =>
  assert.throws(() => createSandboxPolicy(imageId, "shell", limits), /stage/));

for (const [actual, expected, equal] of [
  ["1 2\n", " 1\t2\r\n", true],
  ["", " \t\n", true],
  ["12", "1 2", false],
  ["1.0", "1", false],
  ["A", "a", false],
  ["1 2 3", "1 2", false],
  ["1\u00a02", "1 2", false],
])
  test(`byte token comparison ${JSON.stringify(actual)}`, () =>
    assert.equal(
      compareOutput(Buffer.from(actual), Buffer.from(expected)),
      equal,
    ));
test("invalid UTF-8 byte sequences are not replaced or normalized", () =>
  assert.equal(compareOutput(Buffer.from([255]), Buffer.from([254])), false));
const observation = (patch = {}) => ({
  exitCode: 0,
  stdout: Buffer.from("42\n"),
  stderrBytes: 0,
  ...patch,
});
for (const [patch, verdict] of [
  [{}, "AC"],
  [{ stdout: Buffer.from("41") }, "WA"],
  [{ exitCode: 1 }, "RE"],
  [{ exitCode: null }, "RE"],
  [{ exitCode: 137 }, "RE"],
  [{ stopCause: "cpu" }, "TLE"],
  [{ stopCause: "wall" }, "TLE"],
  [{ stopCause: "memory" }, "MLE"],
  [{ stopCause: "output" }, "RE"],
  [{ stderrBytes: 1048576 }, "RE"],
])
  test(`maps observation to ${verdict}: ${Object.keys(patch)}`, () =>
    assert.equal(
      mapRunVerdict(observation(patch), Buffer.from("42")),
      verdict,
    ));
for (const patch of [
  { exitCode: -1 },
  { exitCode: 1.5 },
  { stopCause: "guessed-oom" },
  { stderrBytes: -1 },
  { stdout: "42" },
])
  test(`rejects malformed driver observation ${Object.keys(patch)}`, () =>
    assert.throws(
      () => mapRunVerdict(observation(patch), Buffer.from("42")),
      /observation/,
    ));
test("successful compilation requires a bounded executable", () => {
  const artifact = Buffer.from([127, 69, 76, 70]);
  assert.equal(
    readCompiledArtifact({ exitCode: 0, diagnosticBytes: 0, artifact }),
    artifact,
  );
  assert.throws(
    () => readCompiledArtifact({ exitCode: 0, diagnosticBytes: 0 }),
    /executable/,
  );
  assert.throws(
    () =>
      readCompiledArtifact({
        exitCode: 0,
        diagnosticBytes: 0,
        artifact: Buffer.alloc(16777217),
      }),
    /executable/,
  );
});
test("compile resource/process failures map to CE, not a host error or fake AC", () => {
  for (const patch of [
    { exitCode: 1 },
    { exitCode: null },
    { stopCause: "wall" },
    { stopCause: "memory" },
    { diagnosticBytes: 262145 },
  ])
    assert.equal(
      readCompiledArtifact({ exitCode: 0, diagnosticBytes: 0, ...patch }),
      undefined,
    );
});
