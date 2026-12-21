import { setTimeout as delay } from "node:timers/promises";
import type { Pool } from "pg";
import type { DockerCli } from "../judge/docker.cli.js";
import { createDockerContainers } from "../judge/docker.containers.js";
import { createDockerSandboxDriver } from "../judge/docker.driver.js";
import { reapExpiredContainers } from "../judge/docker.reaper.js";
import { createSandboxPolicy } from "../judge/sandbox.policy.js";
import { createSandboxJudge } from "../judge/sandbox.runner.js";
import {
  createPostgresWorkerQueue,
  loadConstraintContext,
  loadModelContext,
  createModelAllowance,
} from "./worker.repository.js";
import { createHardRuleChecker } from "../checker/hard-rules.service.js";
import { estimateCkeyCallVnd } from "../checker/model-pricing.js";
import { processNextJob, runWorker } from "./worker.service.js";
import { createSemanticChecker } from "../checker/semantic.service.js";
import { createSourcePreparer } from "../checker/source-preparation.js";
import { createModelProvider } from "../checker/model.provider.js";
import { modelConfig } from "../checker/model.config.js";
import type { ModelProvider } from "../checker/semantic.types.js";
import {
  measureSubmissionStep,
  type SubmissionTelemetry,
} from "../observability/submission-telemetry.js";

export async function runProductionWorker(options: {
  pool: Pool;
  cli: DockerCli;
  scope: string;
  image: string;
  once: boolean;
  signal: AbortSignal;
  onReady?: () => void;
  model?: ReturnType<typeof modelConfig>;
  provider?: ModelProvider;
  telemetry?: SubmissionTelemetry;
}) {
  const { pool, cli, scope, signal, telemetry } = options;
  const model = options.model ?? modelConfig({});
  // Never construct a live provider, inspect a key or open a connection when off.
  const provider: ModelProvider = model.off
    ? async () => {
        throw new Error("Model is off.");
      }
    : (options.provider ??
      createModelProvider({
        provider: model.provider,
        key: model.key!,
        model: model.model!,
      }));
  const local = new AbortController();
  const execution = AbortSignal.any([signal, local.signal]);
  const containers = createDockerContainers(cli, { scope }, telemetry?.measure);
  const driver = createDockerSandboxDriver(cli, containers, telemetry?.measure);
  let background: Promise<void> | undefined;
  let backgroundFailure: unknown;
  try {
    await pool.query(`SELECT job_id, traceparent
     FROM leetkob.judge_jobs
     LIMIT 0`);
    await pool.query(
      `SELECT
         job_id,
         hard_rules,
         semantic_review
       FROM leetkob.judge_results
       LIMIT 0`,
    );
    await reapExpiredContainers(cli, scope);
    const imageId = await driver.resolveImage(options.image);
    const probe = createSandboxPolicy(imageId, "compile", {
      cpuTimeSeconds: 1,
      memoryLimitMb: 64,
    });
    try {
      await driver.create(probe, execution);
      const checked = await cli(
        ["exec", probe.name, "/usr/local/bin/leetkob-limit", "--probe"],
        { signal: execution, timeoutMs: 10000, outputLimitBytes: 1024 },
      );
      if (
        checked.exitCode !== 0 ||
        checked.stdout.toString().trim() !== "leetkob-limit-v1"
      )
        throw new Error("Sandbox image preflight failed.");
    } finally {
      await driver.remove(probe.name);
    }
    if (execution.aborted) return;
    background = (async () => {
      try {
        while (!execution.aborted) {
          await delay(5000, undefined, { signal: execution });
          if (!execution.aborted) await reapExpiredContainers(cli, scope);
        }
      } catch (error) {
        if (!execution.aborted) {
          backgroundFailure = error;
          local.abort();
        }
      }
    })();
    const work = {
      queue: createPostgresWorkerQueue(pool),
      judge: createSandboxJudge(driver, imageId),
      telemetry,
      async checkConstraints(
        payload: import("./worker.types.js").JudgePayload,
        signal: AbortSignal,
      ) {
        const context = await loadConstraintContext(pool, payload.submissionId);
        if (context.source !== payload.source)
          throw new Error("Constraint source changed.");
        const report = await measureSubmissionStep(
          telemetry,
          "checker.hard_rules",
          () =>
            createHardRuleChecker(driver, imageId)(
              context.source,
              context.constraints,
              signal,
            ),
        );
        const modelContext = await loadModelContext(pool, payload.submissionId);
        const semantic = createSemanticChecker({
          off: model.off,
          timeoutMs: model.timeoutMs,
          prepare: createSourcePreparer(driver, imageId),
          reserve: createModelAllowance(
            pool,
            modelContext.labId,
            model.labCallLimit,
          ),
          provider,
          telemetry,
          estimateCallVnd:
            model.provider === "ckey"
              ? (input, output) =>
                  estimateCkeyCallVnd(model.model, input, output)
              : undefined,
        });
        const semanticReport = await measureSubmissionStep(
          telemetry,
          "checker.semantic",
          () =>
            semantic(
              {
                ...context,
                statement: modelContext.statement,
                identities: modelContext.identities,
              },
              report,
              signal,
            ),
        );
        return {
          constraints: context.constraints,
          report,
          semantic: {
            statement: modelContext.statement,
            report: semanticReport,
          },
        };
      },
      signal: execution,
    };
    options.onReady?.();
    if (options.once) await processNextJob(work);
    else await runWorker(work);
    if (backgroundFailure) throw backgroundFailure;
  } finally {
    local.abort();
    await background;
    await driver.close();
  }
}
