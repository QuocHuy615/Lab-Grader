import assert from "node:assert/strict";
import { test } from "node:test";
import { processNextJob } from "../src/worker/worker.service.ts";
const payload = {
  submissionId: "synthetic",
  language: "cpp17",
  source: "int main(){}",
  limits: { cpuTimeSeconds: 1, memoryLimitMb: 64 },
  tests: [{ position: 1, input: "", expectedOutput: "" }],
};
for (const verdict of ["AC", "WA", "TLE", "RE", "MLE", "CE"])
  test(`hard rules run only after valid AC, not ${verdict === "AC" ? "before judging" : verdict}`, async () => {
    const calls = [];
    const report = { constraints: [], report: { decisions: [], semantic: [] } };
    const result = {
      verdict,
      tests: verdict === "CE" ? [] : [{ position: 1, verdict }],
    };
    const outcome = await processNextJob({
      queue: {
        claim: async () => ({ jobId: "j", token: "t", attempt: 1, payload }),
        renew: async () => true,
        complete: async (_c, r, checked) => {
          calls.push("complete");
          assert.deepEqual(r, result);
          assert.deepEqual(checked, verdict === "AC" ? report : undefined);
          return true;
        },
        fail: async () => assert.fail("unexpected retry"),
      },
      judge: async () => {
        calls.push("judge");
        return result;
      },
      checkConstraints: async (input, signal) => {
        calls.push("hard-rules");
        assert.equal(input, payload);
        assert.equal(signal.aborted, false);
        return report;
      },
    });
    assert.equal(outcome, "completed");
    assert.deepEqual(
      calls,
      verdict === "AC"
        ? ["judge", "hard-rules", "complete"]
        : ["judge", "complete"],
    );
  });
test("invalid judge output cannot trigger constraint checks", async () => {
  let failure;
  await processNextJob({
    queue: {
      claim: async () => ({ payload }),
      renew: async () => true,
      fail: async (_c, r) => {
        failure = r;
        return true;
      },
      complete: async () => assert.fail(),
    },
    judge: async () => ({ verdict: "AC", tests: [] }),
    checkConstraints: async () => assert.fail(),
  });
  assert.equal(failure, "invalid-result");
});
test("constraint work remains inside heartbeat and job timeout", async () => {
  let aborted = false,
    completed = false,
    failure;
  await processNextJob({
    leaseMs: 300,
    heartbeatMs: 10,
    jobTimeoutMs: 35,
    queue: {
      claim: async () => ({ payload }),
      renew: async () => true,
      fail: async (_c, r) => {
        failure = r;
        return true;
      },
      complete: async () => {
        completed = true;
      },
    },
    judge: async () => ({
      verdict: "AC",
      tests: [{ position: 1, verdict: "AC" }],
    }),
    checkConstraints: async (_p, signal) =>
      new Promise(() => {
        signal.addEventListener("abort", () => {
          aborted = true;
        });
      }),
  });
  assert.equal(aborted, true);
  assert.equal(completed, false);
  assert.equal(failure, "job-timeout");
});
