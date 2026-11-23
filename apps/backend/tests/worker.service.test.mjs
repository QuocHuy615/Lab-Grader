import assert from "node:assert/strict";
import { test } from "node:test";
import { processNextJob, runWorker } from "../src/worker/worker.service.ts";

const payload = {
  submissionId: `sub-${"a".repeat(32)}`,
  language: "cpp17",
  source: "int main(){}",
  limits: { cpuTimeSeconds: 1, memoryLimitMb: 256 },
  tests: [
    { position: 1, input: "private input", expectedOutput: "private output" },
  ],
};
const valid = { verdict: "AC", tests: [{ position: 1, verdict: "AC" }] };
function harness(overrides = {}) {
  const calls = [];
  const claim = {
    jobId: "synthetic-job",
    token: "synthetic-fence",
    attempt: 1,
    payload,
  };
  const queue = {
    async claim() {
      calls.push("claim");
      return claim;
    },
    async renew() {
      calls.push("renew");
      return true;
    },
    async complete(_claim, result) {
      calls.push(["complete", result]);
      return true;
    },
    async fail(_claim, reason) {
      calls.push(["fail", reason]);
      return true;
    },
    ...overrides,
  };
  return {
    calls,
    queue,
    judge: async () => valid,
    leaseMs: 300,
    heartbeatMs: 10,
    jobTimeoutMs: 200,
    pollMs: 10,
  };
}
test("empty queue does not call judge", async () => {
  const h = harness({ claim: async () => undefined });
  h.judge = async () => assert.fail("judge must not run for empty queue");
  assert.equal(await processNextJob(h), "idle");
});
test("valid result is persisted only after judging, with no HTTP process", async () => {
  const h = harness();
  h.judge = async (input, signal) => {
    assert.deepEqual(input, payload);
    assert.equal(signal.aborted, false);
    h.calls.push("judge");
    return valid;
  };
  assert.equal(await processNextJob(h), "completed");
  assert.deepEqual(h.calls, ["claim", "judge", ["complete", valid]]);
});
test("judge exception stores only a fixed safe failure reason", async () => {
  const h = harness();
  h.judge = async () => {
    throw new Error("PRIVATE_EXCEPTION_WITH_SECRET");
  };
  assert.equal(await processNextJob(h), "retry");
  assert.deepEqual(h.calls, ["claim", ["fail", "judge-error"]]);
});
test("invalid result never completes a job", async () => {
  const h = harness();
  h.judge = async () => ({ ...valid, deduction: 10 });
  assert.equal(await processNextJob(h), "retry");
  assert.deepEqual(h.calls, ["claim", ["fail", "invalid-result"]]);
});
test("heartbeat keeps a slow judge claim alive", async () => {
  const h = harness();
  h.judge = async () => {
    await new Promise((resolve) => setTimeout(resolve, 45));
    return valid;
  };
  assert.equal(await processNextJob(h), "completed");
  assert.ok(h.calls.includes("renew"));
});
test("expired/reassigned heartbeat aborts judging and discards late output", async () => {
  const h = harness({ renew: async () => false });
  let signal;
  h.judge = async (_payload, inputSignal) => {
    signal = inputSignal;
    return new Promise(() => {});
  };
  assert.equal(await processNextJob(h), "lost");
  assert.equal(signal.aborted, true);
  assert.deepEqual(h.calls, ["claim"]);
});
test("timeout aborts a judge that ignores cancellation and records no fake verdict", async () => {
  const h = harness();
  h.jobTimeoutMs = 20;
  let signal;
  h.judge = async (_payload, inputSignal) => {
    signal = inputSignal;
    return new Promise(() => {});
  };
  assert.equal(await processNextJob(h), "retry");
  assert.equal(signal.aborted, true);
  assert.ok(
    h.calls.some(
      (c) => Array.isArray(c) && c[0] === "fail" && c[1] === "job-timeout",
    ),
  );
  assert.ok(!h.calls.some((c) => Array.isArray(c) && c[0] === "complete"));
});
test("shutdown during judging aborts without success or retry writes", async () => {
  const h = harness();
  const stop = new AbortController();
  h.signal = stop.signal;
  h.judge = async (_payload, signal) => {
    stop.abort();
    assert.equal(signal.aborted, true);
    return valid;
  };
  assert.equal(await processNextJob(h), "stopped");
  assert.deepEqual(h.calls, ["claim"]);
});
test("already aborted worker does not claim a job", async () => {
  const h = harness();
  const stop = new AbortController();
  stop.abort();
  h.signal = stop.signal;
  assert.equal(await processNextJob(h), "stopped");
  assert.deepEqual(h.calls, []);
});
test("shutdown while claiming does not start judge or release a claim unsafely", async () => {
  const stop = new AbortController();
  const h = harness();
  const original = h.queue.claim;
  h.queue.claim = async () => {
    const claim = await original();
    stop.abort();
    return claim;
  };
  h.signal = stop.signal;
  h.judge = async () => assert.fail("shutdown must prevent judging");
  assert.equal(await processNextJob(h), "stopped");
  assert.deepEqual(h.calls, ["claim"]);
});
test("database failure during heartbeat aborts and propagates instead of storing a student verdict", async () => {
  const failure = new Error("private database failure");
  const h = harness({
    renew: async () => {
      throw failure;
    },
  });
  h.judge = async () => new Promise(() => {});
  await assert.rejects(processNextJob(h), (error) => error === failure);
  assert.deepEqual(h.calls, ["claim"]);
});
test("uncertain result persistence errors propagate and are not converted to retry writes", async () => {
  const failure = new Error("commit connection lost");
  const h = harness({
    complete: async () => {
      throw failure;
    },
  });
  await assert.rejects(processNextJob(h), (error) => error === failure);
  assert.deepEqual(h.calls, ["claim"]);
});
test("stale completion is discarded", async () => {
  const h = harness({ complete: async () => false });
  assert.equal(await processNextJob(h), "lost");
});

test("late judge resolution after losing ownership cannot write a result", async () => {
  const h = harness({ renew: async () => false });
  let release;
  h.judge = async () =>
    new Promise((resolve) => {
      release = resolve;
    });
  assert.equal(await processNextJob(h), "lost");
  release(valid);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(h.calls, ["claim"]);
});
test("failure-persistence errors propagate without hiding database errors", async () => {
  const failure = new Error("failure persistence unavailable");
  const h = harness({
    fail: async () => {
      throw failure;
    },
  });
  h.judge = async () => {
    throw new Error("judge unavailable");
  };
  await assert.rejects(processNextJob(h), (error) => error === failure);
});
test("idle polling wait is abortable and does not busy loop", async () => {
  const stop = new AbortController();
  let count = 0;
  const h = harness({
    claim: async () => {
      count++;
      setTimeout(() => stop.abort(), 10);
      return undefined;
    },
  });
  await runWorker({ ...h, pollMs: 60_000, signal: stop.signal });
  assert.equal(count, 1);
});
test("worker loops to next job until its owner aborts", async () => {
  const stop = new AbortController();
  let completed = 0;
  const h = harness({
    complete: async () => {
      completed++;
      if (completed === 2) stop.abort();
      return true;
    },
  });
  await runWorker({ ...h, signal: stop.signal });
  assert.equal(completed, 2);
});
for (const options of [
  { leaseMs: 0 },
  { heartbeatMs: 0 },
  { leaseMs: 300, heartbeatMs: 150 },
  { jobTimeoutMs: 0 },
  { pollMs: 0 },
])
  test(`rejects invalid worker settings ${JSON.stringify(options)}`, async () => {
    const h = harness();
    await assert.rejects(processNextJob({ ...h, ...options }), RangeError);
    assert.deepEqual(h.calls, []);
  });
