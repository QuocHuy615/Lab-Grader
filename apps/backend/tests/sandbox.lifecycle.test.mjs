import assert from "node:assert/strict";
import { test } from "node:test";
import { createSandboxJudge } from "../src/judge/sandbox.runner.ts";

const imageId = `sha256:${"b".repeat(64)}`;
const payload = () => ({
  submissionId: `sub-${"a".repeat(32)}`,
  language: "cpp17",
  source: "// unchanged\r\nint main(){}\r\n",
  limits: { cpuTimeSeconds: 1, memoryLimitMb: 64 },
  tests: [
    { position: 1, input: "INPUT_ONE", expectedOutput: "ANSWER_ONE" },
    { position: 2, input: "INPUT_TWO", expectedOutput: "ANSWER_TWO" },
  ],
});
function harness(overrides = {}) {
  const events = [];
  const artifact = Buffer.from([127, 69, 76, 70]);
  const driver = {
    async create(policy) {
      events.push(["create", policy]);
    },
    async compile(policy, source) {
      events.push(["compile", policy.name, source]);
      return { exitCode: 0, diagnosticBytes: 0, artifact };
    },
    async run(policy, bytes, input) {
      events.push(["run", policy.name, bytes, input]);
      return {
        exitCode: 0,
        stdout: Buffer.from(
          input === "INPUT_ONE" ? "ANSWER_ONE" : "ANSWER_TWO",
        ),
        stderrBytes: 0,
      };
    },
    async remove(name) {
      events.push(["remove", name]);
    },
    ...overrides,
  };
  return { driver, events, artifact };
}
test("fresh compile/test containers are removed before returning only worker verdict fields", async () => {
  const h = harness();
  const result = await createSandboxJudge(h.driver, imageId)(
    payload(),
    new AbortController().signal,
  );
  assert.deepEqual(result, {
    verdict: "AC",
    tests: [
      { position: 1, verdict: "AC" },
      { position: 2, verdict: "AC" },
    ],
  });
  assert.deepEqual(
    h.events.map((e) => e[0]),
    [
      "create",
      "compile",
      "remove",
      "create",
      "run",
      "remove",
      "create",
      "run",
      "remove",
    ],
  );
  const names = h.events.filter((e) => e[0] === "create").map((e) => e[1].name);
  assert.equal(new Set(names).size, 3);
  assert.deepEqual(
    h.events.filter((e) => e[0] === "remove").map((e) => e[1]),
    names,
  );
  assert.equal(h.events.find((e) => e[0] === "compile")[2], payload().source);
  assert.deepEqual(
    h.events.filter((e) => e[0] === "run").map((e) => e[3]),
    ["INPUT_ONE", "INPUT_TWO"],
  );
  assert.ok(!JSON.stringify(h.events).includes("ANSWER_ONE"));
});
test("compile failure cleans up and returns CE without running tests", async () => {
  const h = harness({
    compile: async () => ({ exitCode: 1, diagnosticBytes: 100 }),
  });
  assert.deepEqual(
    await createSandboxJudge(h.driver, imageId)(
      payload(),
      new AbortController().signal,
    ),
    { verdict: "CE", tests: [] },
  );
  assert.deepEqual(
    h.events.map((e) => e[0]),
    ["create", "remove"],
  );
});
test("judge runs all tests and overall verdict is the first failed test", async () => {
  const h = harness({
    run: async (_policy, _bytes, input) => ({
      exitCode: input === "INPUT_ONE" ? 1 : 0,
      stdout: Buffer.from("wrong"),
      stderrBytes: 0,
    }),
  });
  assert.deepEqual(
    await createSandboxJudge(h.driver, imageId)(
      payload(),
      new AbortController().signal,
    ),
    {
      verdict: "RE",
      tests: [
        { position: 1, verdict: "RE" },
        { position: 2, verdict: "WA" },
      ],
    },
  );
  assert.equal(h.events.filter((e) => e[0] === "remove").length, 3);
});
for (const stage of ["create", "compile", "run"])
  test(`driver ${stage} error is infrastructure failure after cleanup`, async () => {
    const failure = new Error("synthetic driver error");
    const h = harness({
      [stage]: async () => {
        throw failure;
      },
    });
    await assert.rejects(
      createSandboxJudge(h.driver, imageId)(
        payload(),
        new AbortController().signal,
      ),
      (error) => error === failure,
    );
    assert.equal(h.events.at(-1)[0], "remove");
  });
test("cleanup failure prevents returning an apparently successful verdict", async () => {
  const failure = new Error("could not remove owned container");
  const h = harness({
    remove: async () => {
      throw failure;
    },
  });
  await assert.rejects(
    createSandboxJudge(h.driver, imageId)(
      payload(),
      new AbortController().signal,
    ),
    (error) => error === failure,
  );
});
function fastTimers(record) {
  return (callback, ms) => {
    record.push(ms);
    const timer = setTimeout(callback, 5);
    return () => clearTimeout(timer);
  };
}
test("compile wall timeout aborts operation and removes whole container before CE", async () => {
  const times = [];
  let signal;
  const h = harness({
    compile: async (_policy, _source, inputSignal) => {
      signal = inputSignal;
      return new Promise(() => {});
    },
  });
  const result = await createSandboxJudge(
    h.driver,
    imageId,
    fastTimers(times),
  )(payload(), new AbortController().signal);
  assert.deepEqual(result, { verdict: "CE", tests: [] });
  assert.equal(signal.aborted, true);
  assert.deepEqual(times, [10000]);
  assert.equal(h.events.at(-1)[0], "remove");
});
test("runtime wall timeout destroys each container and produces TLE for every timed-out test", async () => {
  const times = [];
  const signals = [];
  const h = harness({
    run: async (_policy, _bytes, _input, signal) => {
      signals.push(signal);
      return new Promise(() => {});
    },
  });
  const result = await createSandboxJudge(
    h.driver,
    imageId,
    fastTimers(times),
  )(payload(), new AbortController().signal);
  assert.deepEqual(result, {
    verdict: "TLE",
    tests: [
      { position: 1, verdict: "TLE" },
      { position: 2, verdict: "TLE" },
    ],
  });
  assert.deepEqual(times, [10000, 3000, 3000]);
  assert.ok(signals.every((s) => s.aborted));
  assert.equal(h.events.filter((e) => e[0] === "remove").length, 3);
});
for (const stage of ["create", "compile", "run"])
  test(`external cancellation during ${stage} rejects after cleanup instead of returning CE/TLE`, async () => {
    const stop = new AbortController();
    let pendingSignal;
    const h = harness({
      [stage]: async (...args) => {
        pendingSignal = args.at(-1);
        stop.abort();
        return new Promise(() => {});
      },
    });
    await assert.rejects(
      createSandboxJudge(h.driver, imageId)(payload(), stop.signal),
      { name: "AbortError" },
    );
    assert.equal(pendingSignal.aborted, true);
    assert.equal(h.events.at(-1)[0], "remove");
  });
test("already aborted request creates no containers", async () => {
  const h = harness();
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(
    createSandboxJudge(h.driver, imageId)(payload(), stop.signal),
    { name: "AbortError" },
  );
  assert.deepEqual(h.events, []);
});
test("cancellation while cleaning up discards a completed compile result", async () => {
  const stop = new AbortController();
  const h = harness({ remove: async () => stop.abort() });
  await assert.rejects(
    createSandboxJudge(h.driver, imageId)(payload(), stop.signal),
    { name: "AbortError" },
  );
  assert.ok(!h.events.some((e) => e[0] === "run"));
});
test("missing executable is an infrastructure error after compile container cleanup", async () => {
  const h = harness({
    compile: async () => ({ exitCode: 0, diagnosticBytes: 0 }),
  });
  await assert.rejects(
    createSandboxJudge(h.driver, imageId)(
      payload(),
      new AbortController().signal,
    ),
    /executable/,
  );
  assert.equal(h.events.at(-1)[0], "remove");
});
for (const mutate of [
  (p) => {
    p.language = "python";
  },
  (p) => {
    p.source = "x".repeat(65537);
  },
  (p) => {
    p.source = "\ud800";
  },
  (p) => {
    p.source = "\0";
  },
  (p) => {
    p.tests = [];
  },
  (p) => {
    p.tests[0].position = 2;
  },
  (p) => {
    p.tests[0].input = "x".repeat(1048577);
  },
  (p) => {
    p.tests[0].expectedOutput = null;
  },
])
  test(`invalid payload rejected before container creation: ${mutate}`, async () => {
    const h = harness();
    const p = payload();
    mutate(p);
    await assert.rejects(
      createSandboxJudge(h.driver, imageId)(p, new AbortController().signal),
      /payload/,
    );
    assert.deepEqual(h.events, []);
  });
