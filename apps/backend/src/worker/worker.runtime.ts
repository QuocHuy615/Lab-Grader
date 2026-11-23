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
} from "./worker.repository.js";
import { createHardRuleChecker } from "../checker/hard-rules.service.js";
import { processNextJob, runWorker } from "./worker.service.js";

export async function runProductionWorker(options: {
  pool: Pool;
  cli: DockerCli;
  scope: string;
  image: string;
  once: boolean;
  signal: AbortSignal;
  onReady?: () => void;
}) {
  const { pool, cli, scope, signal } = options;
  const local = new AbortController();
  const execution = AbortSignal.any([signal, local.signal]);
  const containers = createDockerContainers(cli, { scope });
  const driver = createDockerSandboxDriver(cli, containers);
  let background: Promise<void> | undefined;
  let backgroundFailure: unknown;
  try {
    await pool.query("SELECT job_id FROM leetkob.judge_jobs LIMIT 0");
    await pool.query(
      "SELECT job_id, hard_rules FROM leetkob.judge_results LIMIT 0",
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
      async checkConstraints(
        payload: import("./worker.types.js").JudgePayload,
        signal: AbortSignal,
      ) {
        const context = await loadConstraintContext(pool, payload.submissionId);
        if (context.source !== payload.source)
          throw new Error("Constraint source changed.");
        const report = await createHardRuleChecker(driver, imageId)(
          context.source,
          context.constraints,
          signal,
        );
        return { constraints: context.constraints, report };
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
