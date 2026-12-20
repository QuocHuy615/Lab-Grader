import { loadRootEnv } from "../config/env.js";
import { createDatabasePool } from "../db/pool.js";
import { createDockerCli } from "../judge/docker.cli.js";
import { workerConfig } from "./worker.config.js";
import { runProductionWorker } from "./worker.runtime.js";
import { modelConfig } from "../checker/model.config.js";
import { createSubmissionTelemetry } from "../observability/submission-telemetry.js";

async function main() {
  loadRootEnv(true);
  const config = workerConfig(process.env, process.argv.slice(2));
  const model = modelConfig(process.env);
  const stop = new AbortController();
  const pool = createDatabasePool(config.connectionString);
  const telemetry = createSubmissionTelemetry("worker");
  let databaseFailed = false;
  pool.on("error", () => {
    databaseFailed = true;
    stop.abort();
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => stop.abort());
  // An IPC parent may request the same graceful shutdown in cross-platform tests.
  if (process.send)
    process.on("message", (message) => {
      if (
        message &&
        typeof message === "object" &&
        "type" in message &&
        message.type === "shutdown"
      )
        stop.abort();
    });
  try {
    await runProductionWorker({
      ...config,
      model,
      pool,
      cli: createDockerCli(),
      signal: stop.signal,
      telemetry,
      onReady: () => console.log("LeeTKOB worker ready."),
    });
    if (databaseFailed) throw new Error("Worker database connection failed.");
    console.log("LeeTKOB worker stopped.");
  } catch (error) {
    if (!(
      stop.signal.aborted &&
      !databaseFailed &&
      error instanceof Error &&
      error.name === "AbortError"
    ))
      throw error;
    console.log("LeeTKOB worker stopped.");
  } finally {
    await Promise.all([pool.end(), telemetry.shutdown()]);
    if (process.connected) process.disconnect?.();
  }
}
void main().catch(() => {
  console.error(
    "LeeTKOB worker failed. Check database, Docker, sandbox image and model configuration.",
  );
  process.exitCode = 1;
});
