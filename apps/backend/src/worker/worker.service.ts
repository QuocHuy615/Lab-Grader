import { setTimeout as delay } from "node:timers/promises";
import type {
  Judge,
  WorkerQueue,
  JudgePayload,
  ConstraintCheck,
} from "./worker.types.js";
import {
  InvalidJudgeResult,
  validateJudgeResult,
} from "./worker.validation.js";

export interface WorkerOptions {
  queue: WorkerQueue;
  judge: Judge;
  checkConstraints?: (
    payload: JudgePayload,
    signal: AbortSignal,
  ) => Promise<ConstraintCheck>;
  signal?: AbortSignal;
  leaseMs?: number;
  heartbeatMs?: number;
  jobTimeoutMs?: number;
  pollMs?: number;
}

export type WorkerOutcome = "idle" | "completed" | "retry" | "lost" | "stopped";
function settings(options: WorkerOptions) {
  const config = {
    leaseMs: options.leaseMs ?? 30_000,
    heartbeatMs: options.heartbeatMs ?? 10_000,
    jobTimeoutMs: options.jobTimeoutMs ?? 1_800_000,
    pollMs: options.pollMs ?? 1000,
  };
  for (const value of Object.values(config))
    if (!Number.isInteger(value) || value < 1)
      throw new RangeError("Worker settings must be positive integers.");
  if (
    config.leaseMs < 100 ||
    config.leaseMs > 300_000 ||
    config.heartbeatMs > config.leaseMs / 3 ||
    config.jobTimeoutMs > 1_800_000 ||
    config.pollMs > 60_000
  )
    throw new RangeError("Worker settings exceed allowed limits.");
  return config;
}

async function wait(ms: number, signal?: AbortSignal) {
  try {
    await delay(ms, undefined, { signal });
  } catch (error) {
    if (!signal?.aborted) throw error;
  }
}

export async function processNextJob(
  options: WorkerOptions,
): Promise<WorkerOutcome> {
  const config = settings(options);
  const { queue, judge, signal } = options;
  if (signal?.aborted) return "stopped";
  const claim = await queue.claim(config.leaseMs);
  if (signal?.aborted) return "stopped";
  if (!claim) return "idle";
  const execution = new AbortController();
  const heartbeat = new AbortController();
  let cause: "shutdown" | "timeout" | "lost" | undefined;
  let heartbeatFailure: unknown;
  const cancel = (reason: typeof cause) => {
    if (!cause) {
      cause = reason;
      execution.abort();
    }
  };
  const onShutdown = () => cancel("shutdown");
  signal?.addEventListener("abort", onShutdown, { once: true });
  const timer = setTimeout(() => cancel("timeout"), config.jobTimeoutMs);
  const heartbeatTask = (async () => {
    while (!heartbeat.signal.aborted) {
      await wait(config.heartbeatMs, heartbeat.signal);
      if (heartbeat.signal.aborted) break;
      try {
        if (!(await queue.renew(claim, config.leaseMs))) {
          cancel("lost");
          break;
        }
      } catch (error) {
        heartbeatFailure = error;
        cancel("lost");
        break;
      }
    }
  })();
  const cancelled = new Promise<{ type: "cancelled" }>((resolve) =>
    execution.signal.addEventListener(
      "abort",
      () => resolve({ type: "cancelled" }),
      { once: true },
    ),
  );
  // Attach both handlers immediately, even if an adapter ignores cancellation.
  const judging = Promise.resolve()
    .then(() => judge(claim.payload, execution.signal))
    .then(async (value) => {
      const result = validateJudgeResult(
        value,
        claim.payload.tests.map((t) => t.position),
      );
      const checked =
        result.verdict === "AC" && options.checkConstraints
          ? await options.checkConstraints(claim.payload, execution.signal)
          : undefined;
      return { type: "result" as const, value: result, checked };
    })
    .catch((error: unknown) => ({
      type:
        error instanceof InvalidJudgeResult
          ? ("invalid" as const)
          : ("error" as const),
    }));
  let outcome;
  try {
    outcome = await Promise.race([judging, cancelled]);
  } finally {
    clearTimeout(timer);
    heartbeat.abort();
    await heartbeatTask;
    signal?.removeEventListener("abort", onShutdown);
  }
  if (heartbeatFailure) throw heartbeatFailure;
  if (cause === "shutdown" || signal?.aborted) return "stopped";
  if (cause === "lost") return "lost";
  if (cause === "timeout")
    return (await queue.fail(claim, "job-timeout")) ? "retry" : "lost";
  if (outcome.type !== "result")
    return (await queue.fail(
      claim,
      outcome.type === "invalid" ? "invalid-result" : "judge-error",
    ))
      ? "retry"
      : "lost";
  let result;
  try {
    result = validateJudgeResult(
      outcome.value,
      claim.payload.tests.map((test) => test.position),
    );
  } catch (error) {
    if (!(error instanceof InvalidJudgeResult)) throw error;
    return (await queue.fail(claim, "invalid-result")) ? "retry" : "lost";
  }
  return (await queue.complete(claim, result, outcome.checked))
    ? "completed"
    : "lost";
}

export async function runWorker(
  options: WorkerOptions & { signal: AbortSignal },
): Promise<void> {
  const config = settings(options);
  while (!options.signal.aborted) {
    const outcome = await processNextJob(options);
    if (outcome === "idle" || outcome === "retry" || outcome === "lost")
      await wait(config.pollMs, options.signal);
  }
}
