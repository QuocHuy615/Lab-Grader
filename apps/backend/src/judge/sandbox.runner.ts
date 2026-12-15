import type { JudgePayload, JudgeResult } from "../worker/worker.types.js";
import type { SandboxDriver, SandboxPolicy } from "./sandbox.types.js";
import { createSandboxPolicy } from "./sandbox.policy.js";
import { mapRunVerdict, readCompiledArtifact } from "./sandbox.verdict.js";

// Scheduling is injectable only as a trusted constructor dependency for tests,
// never as a submission/body setting or environment override.
export type SandboxScheduler = (
  callback: () => void,
  milliseconds: number,
) => () => void;
const schedule: SandboxScheduler = (callback, milliseconds) => {
  const timer = setTimeout(callback, milliseconds);
  return () => clearTimeout(timer);
};
class StageTimeout extends Error {}
function cancelled() {
  const error = new Error("Sandbox execution cancelled.");
  error.name = "AbortError";
  return error;
}

function assertActive(signal: AbortSignal) {
  if (signal.aborted) throw cancelled();
}

function validText(value: unknown, maximum: number): value is string {
  return (
    typeof value === "string" &&
    !/[\uD800-\uDFFF]/u.test(value) &&
    !value.includes("\0") &&
    Buffer.byteLength(value, "utf8") <= maximum
  );
}

function validatePayload(payload: JudgePayload) {
  if (
    !payload ||
    payload.language !== "cpp17" ||
    !validText(payload.source, 65536) ||
    !payload.source.trim() ||
    !Array.isArray(payload.tests) ||
    payload.tests.length < 1 ||
    payload.tests.length > 100
  )
    throw new TypeError("Invalid sandbox payload.");
  let total = 0;
  for (const [index, test] of payload.tests.entries()) {
    if (
      !test ||
      test.position !== index + 1 ||
      !validText(test.input, 1048576) ||
      !validText(test.expectedOutput, 1048576)
    )
      throw new TypeError("Invalid sandbox payload tests.");
    total +=
      Buffer.byteLength(test.input, "utf8") +
      Buffer.byteLength(test.expectedOutput, "utf8");
  }
  if (total > 2097152)
    throw new TypeError("Invalid sandbox payload test size.");
}

export function createSandboxJudge(
  driver: SandboxDriver,
  imageId: string,
  scheduler: SandboxScheduler = schedule,
) {
  // Validate image identity at construction; the driver resolves tags elsewhere.
  createSandboxPolicy(imageId, "compile", {
    cpuTimeSeconds: 1,
    memoryLimitMb: 64,
  });
  return async (
    payload: JudgePayload,
    signal: AbortSignal,
  ): Promise<JudgeResult> => {
    assertActive(signal);
    validatePayload(payload);
    const compilePolicy = createSandboxPolicy(
      imageId,
      "compile",
      payload.limits,
    );
    async function inContainer<T>(
      policy: SandboxPolicy,
      operation: (signal: AbortSignal) => Promise<T>,
    ): Promise<T> {
      assertActive(signal);
      const execution = new AbortController();
      let timedOut = false;
      let stopTimer: (() => void) | undefined;
      const abort = () => execution.abort();
      const aborted = new Promise<never>((_resolve, reject) =>
        execution.signal.addEventListener(
          "abort",
          () => reject(timedOut ? new StageTimeout() : cancelled()),
          { once: true },
        ),
      );
      signal.addEventListener("abort", abort, { once: true });
      try {
        await Promise.race([driver.create(policy, execution.signal), aborted]);
        assertActive(signal);
        stopTimer = scheduler(() => {
          timedOut = true;
          execution.abort();
        }, policy.wallTimeMs);
        return await Promise.race([
          Promise.resolve().then(() => operation(execution.signal)),
          aborted,
        ]);
      } finally {
        stopTimer?.();
        signal.removeEventListener("abort", abort);
        // Never pass an aborted operation signal into cleanup. The real driver
        // must bound removal itself and verify the entire container is gone.
        await driver.remove(policy.name);
      }
    }
    let artifact;
    try {
      const compiled = await inContainer(compilePolicy, (execution) =>
        driver.compile(compilePolicy, payload.source, execution),
      );
      assertActive(signal);
      artifact = readCompiledArtifact(compiled);
    } catch (error) {
      assertActive(signal);
      if (!(error instanceof StageTimeout)) throw error;
    }
    if (!artifact) return { verdict: "CE", tests: [] };
    const tests: JudgeResult["tests"] = [];
    for (const test of payload.tests) {
      const policy = createSandboxPolicy(imageId, "run", payload.limits);
      try {
        const observed = await inContainer(policy, (execution) =>
          driver.run(policy, artifact, test.input, execution),
        );
        assertActive(signal);
        tests.push({
          position: test.position,
          verdict: mapRunVerdict(
            observed,
            Buffer.from(test.expectedOutput, "utf8"),
          ),
        });
      } catch (error) {
        assertActive(signal);
        if (!(error instanceof StageTimeout)) throw error;
        tests.push({ position: test.position, verdict: "TLE" });
      }
    }
    return {
      verdict: tests.find((test) => test.verdict !== "AC")?.verdict ?? "AC",
      tests,
    };
  };
}
