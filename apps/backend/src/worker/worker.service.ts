import { setTimeout as delay } from "node:timers/promises";
import { SpanKind } from "@opentelemetry/api";
import {
  measureSubmissionStep,
  type SubmissionTelemetry,
} from "../observability/submission-telemetry.js";
import type {
  Judge,
  WorkerQueue,
  JudgePayload,
  ConstraintCheck,
  JobClaim,
  FailureReason,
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
  telemetry?: SubmissionTelemetry;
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
  const { queue, signal, telemetry } = options;
  if (signal?.aborted) return "stopped";
  const claim = await queue.claim(config.leaseMs);
  if (signal?.aborted) return "stopped";
  if (!claim) return "idle";
  if (!telemetry) return executeClaim(options, config, claim);
  return telemetry.measure(
    "worker.process",
    async () => {
      if (claim.queuedAt) {
        telemetry.record({
          queueAgeMs: Math.max(0, Date.now() - claim.queuedAt.getTime()),
        });
      }
      const outcome = await executeClaim(options, config, claim);
      telemetry.record({ outcome });
      return outcome;
    },
    {
      kind: SpanKind.CONSUMER,
      traceparent: claim.traceparent,
      correlation: {
        submissionId: claim.payload.submissionId,
        jobId: claim.jobId,
        attempt: claim.attempt,
      },
    },
  );
}

async function executeClaim(
  options: WorkerOptions,
  config: ReturnType<typeof settings>,
  claim: JobClaim,
): Promise<WorkerOutcome> {
  const { queue, judge, signal, telemetry } = options;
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
    .then(() =>
      measureSubmissionStep(telemetry, "judge.sandbox", () =>
        judge(claim.payload, execution.signal),
      ),
    )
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
  const persistFailure = async (
    reason: FailureReason,
  ): Promise<WorkerOutcome> => {
    telemetry?.record({ failureReason: reason });
    const stored = await measureSubmissionStep(telemetry, "result.fail", () =>
      queue.fail(claim, reason),
    );
    return stored ? "retry" : "lost";
  };
  if (cause === "timeout") return persistFailure("job-timeout");
  if (outcome.type !== "result")
    return persistFailure(
      outcome.type === "invalid" ? "invalid-result" : "judge-error",
    );
  let result;
  try {
    result = validateJudgeResult(
      outcome.value,
      claim.payload.tests.map((test) => test.position),
    );
  } catch (error) {
    if (!(error instanceof InvalidJudgeResult)) throw error;
    return persistFailure("invalid-result");
  }
  telemetry?.record({ verdict: result.verdict });
  return measureSubmissionStep(telemetry, "result.persist", async () => {
    const stored = await queue.complete(claim, result, outcome.checked);
    telemetry?.record({
      outcome: stored ? "completed" : "lost",
      verdict: result.verdict,
    });
    return stored ? "completed" : "lost";
  });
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
