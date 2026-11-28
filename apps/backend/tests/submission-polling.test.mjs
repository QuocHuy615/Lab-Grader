import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { watchSubmission } from "../../frontend/src/features/submissions/submission.polling.ts";
const initial = {
  submissionId: `sub-${"a".repeat(32)}`,
  labId: "lab-a",
  language: "cpp17",
  status: "queued",
  submittedAt: "2026-11-24T01:00:00.000Z",
};
test("poll serially through running to completed and stop on terminal state", async () => {
  let calls = 0;
  const seen = [];
  let finish;
  const complete = new Promise((resolve) => {
    finish = resolve;
  });
  const stop = watchSubmission({
    initial,
    intervalMs: 2,
    load: async (id) => {
      assert.equal(id, initial.submissionId);
      calls++;
      return {
        ...initial,
        status: calls === 1 ? "running" : "completed",
        ...(calls === 2
          ? {
              result: {
                verdict: "WA",
                tests: [{ position: 1, verdict: "WA" }],
              },
            }
          : {}),
      };
    },
    onUpdate: (r) => {
      seen.push(r.status);
      if (r.status === "completed") finish();
    },
    onError: () => assert.fail(),
  });
  try {
    await complete;
    await delay(15);
    assert.deepEqual(seen, ["running", "completed"]);
    assert.equal(calls, 2);
  } finally {
    stop();
  }
});
test("slow GET cannot overlap another poll", async () => {
  let calls = 0,
    resolve;
  const pending = new Promise((r) => {
    resolve = r;
  });
  const stop = watchSubmission({
    initial,
    intervalMs: 2,
    load: async () => {
      calls++;
      return pending;
    },
    onUpdate: () => assert.fail(),
    onError: () => assert.fail(),
  });
  await delay(20);
  assert.equal(calls, 1);
  stop();
  resolve({ ...initial, status: "running" });
  await delay(5);
});
test("switch/unmount aborts in-flight GET and discards a late response", async () => {
  let started, resolve, signal;
  const began = new Promise((r) => {
    started = r;
  });
  const stop = watchSubmission({
    initial,
    intervalMs: 1,
    load: async (_id, s) => {
      signal = s;
      started();
      return new Promise((r) => {
        resolve = r;
      });
    },
    onUpdate: () => assert.fail("stale update"),
    onError: () => assert.fail("abort is not an error"),
  });
  await began;
  stop();
  assert.equal(signal.aborted, true);
  resolve({ ...initial, status: "completed" });
  await delay(5);
});
for (const status of ["completed", "failed"])
  test(`initial ${status} never polls`, async () => {
    const stop = watchSubmission({
      initial: { ...initial, status },
      intervalMs: 1,
      load: async () => assert.fail(),
      onUpdate: () => assert.fail(),
      onError: () => assert.fail(),
    });
    await delay(5);
    stop();
  });
test("GET error stops polling without retrying", async () => {
  let calls = 0,
    done;
  const failed = new Promise((r) => {
    done = r;
  });
  const stop = watchSubmission({
    initial,
    intervalMs: 1,
    load: async () => {
      calls++;
      throw Error("synthetic offline");
    },
    onUpdate: () => assert.fail(),
    onError: (e) => {
      assert.match(e.message, /offline/);
      done();
    },
  });
  try {
    await failed;
    await delay(10);
    assert.equal(calls, 1);
  } finally {
    stop();
  }
});
test("a different submission ID can never replace the selected receipt", async () => {
  let done;
  const failed = new Promise((r) => {
    done = r;
  });
  const stop = watchSubmission({
    initial,
    intervalMs: 1,
    load: async () => ({ ...initial, submissionId: `sub-${"b".repeat(32)}` }),
    onUpdate: () => assert.fail(),
    onError: () => done(),
  });
  try {
    await failed;
  } finally {
    stop();
  }
});
