import { availableParallelism } from "node:os";
import { readFile, stat } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

const [labId, reportDir] = process.argv.slice(2);
if (!/^lab-pa5-load-[a-f0-9]{16}$/.test(labId) || !reportDir) {
  throw new Error(
    "Supply the synthetic load lab ID and the private run directory.",
  );
}

function backend(path) {
  return import(pathToFileURL(resolve("apps/backend/src", path)).href);
}

const { loadRootEnv } = await backend("config/env.ts");
const { createDatabasePool } = await backend("db/pool.ts");
loadRootEnv(true);
const pool = createDatabasePool(process.env.DATABASE_URL);

function emit(event, fields) {
  console.log(
    JSON.stringify({ event, utc: new Date().toISOString(), ...fields }),
  );
}

async function alerts() {
  const response = await fetch("http://127.0.0.1:9090/api/v1/alerts", {
    signal: AbortSignal.timeout(4_000),
  });
  if (!response.ok) throw new Error("Prometheus alerts endpoint failed.");
  const payload = await response.json();
  return payload.data.alerts.map(({ labels, state, activeAt, value }) => ({
    name: labels.alertname,
    state,
    activeAt,
    value: Number(value),
  }));
}

let previousCpu;
async function host() {
  const [stats, memory] = await Promise.all([
    readFile("/proc/stat", "utf8"),
    readFile("/proc/meminfo", "utf8"),
  ]);
  const cpu = stats
    .split("\n", 1)[0]
    .trim()
    .split(/\s+/)
    .slice(1, 9)
    .map(Number);
  const busy = cpu[0] + cpu[1] + cpu[2] + cpu[5] + cpu[6] + cpu[7];
  const current = {
    total: cpu.reduce((sum, value) => sum + value, 0),
    busy,
    ioWait: cpu[4],
  };
  const ticks = previousCpu ? current.total - previousCpu.total : 0;
  const result = {
    cpuBusyPercent:
      ticks > 0 ? (100 * (current.busy - previousCpu.busy)) / ticks : null,
    cpuIoWaitPercent:
      ticks > 0 ? (100 * (current.ioWait - previousCpu.ioWait)) / ticks : null,
    memoryAvailableMiB:
      Number(/^MemAvailable:\s+(\d+)/m.exec(memory)?.[1]) / 1024,
  };
  previousCpu = current;
  return result;
}

async function cohort() {
  const {
    rows: [sample],
  } = await pool.query(
    `SELECT
       count(*)::int AS created,
       count(*) FILTER (WHERE j.status = 'queued')::int AS waiting,
       count(*) FILTER (WHERE j.status = 'running')::int AS running,
       count(*) FILTER (WHERE j.status = 'failed')::int AS failed,
       count(r.job_id)::int AS completed,
       min(s.submitted_at) AS "firstReceived",
       COALESCE(EXTRACT(EPOCH FROM (
         clock_timestamp() - min(j.created_at) FILTER (WHERE j.status = 'queued')
       )), 0)::double precision AS "oldestWaitingSeconds"
     FROM leetkob.submissions s
     JOIN leetkob.judge_jobs j USING (submission_id)
     LEFT JOIN leetkob.judge_results r USING (submission_id)
     WHERE s.lab_id = $1`,
    [labId],
  );
  return sample;
}

async function totals() {
  const {
    rows: [result],
  } = await pool.query(
    `WITH measured AS (
       SELECT s.student_id, s.submitted_at, j.status, j.attempts, j.last_error,
              r.completed_at, r.verdict, r.semantic_review -> 'report' -> 'calls' AS calls,
              EXTRACT(EPOCH FROM (r.completed_at - s.submitted_at)) AS seconds
       FROM leetkob.submissions s
       LEFT JOIN leetkob.judge_jobs j USING (submission_id)
       LEFT JOIN leetkob.judge_results r USING (submission_id)
       WHERE s.lab_id = $1
     ), model_usage AS (
       SELECT count(*)::int AS "callCount",
              count(*) FILTER (WHERE item -> 'metadata' ->> 'inputTokens' IS NOT NULL
                AND item -> 'metadata' ->> 'outputTokens' IS NOT NULL)::int AS "callsWithTokens",
              COALESCE(sum((item -> 'metadata' ->> 'inputTokens')::bigint), 0)::double precision AS "inputTokens",
              COALESCE(sum((item -> 'metadata' ->> 'outputTokens')::bigint), 0)::double precision AS "outputTokens"
       FROM measured CROSS JOIN LATERAL jsonb_array_elements(calls) AS item
     )
     SELECT
       count(*)::int AS submitted,
       (count(*) - count(DISTINCT student_id))::int AS duplicates,
       count(*) FILTER (WHERE status IS NULL)::int AS missing_jobs,
       count(completed_at)::int AS completed,
       count(*) FILTER (WHERE status = 'failed')::int AS failed,
       count(*) FILTER (WHERE verdict = 'AC')::int AS ac,
       count(*) FILTER (WHERE seconds BETWEEN 0 AND 60)::int AS within_60_seconds,
       count(*) FILTER (WHERE attempts > 1)::int AS retried_jobs,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds) AS p50_seconds,
       percentile_cont(0.95) WITHIN GROUP (ORDER BY seconds) AS p95_seconds,
       max(seconds)::double precision AS max_seconds,
       min(submitted_at) AS first_received,
       max(submitted_at) AS last_received,
       max(completed_at) AS last_verdict,
       count(*) FILTER (WHERE jsonb_array_length(calls) > 0)::int AS submissions_reaching_model,
       (SELECT row_to_json(model_usage) FROM model_usage) AS recorded_model_usage,
       COALESCE((SELECT calls FROM leetkob.model_lab_usage WHERE lab_id = $1), 0)::int AS model_calls_reserved,
       COALESCE(array_agg(DISTINCT last_error) FILTER (WHERE status = 'failed' AND last_error IS NOT NULL), '{}') AS failure_reasons
     FROM measured`,
    [labId],
  );
  return result;
}

try {
  emit("vps.observe", { labId, cpuCount: availableParallelism() });
  const stopAt = Date.now() + 17 * 60_000;
  while (Date.now() < stopAt) {
    const [sample, resources, activeAlerts] = await Promise.all([
      cohort(),
      host(),
      alerts().catch(() => null),
    ]);
    emit("vps.sample", { ...sample, ...resources, activeAlerts });
    const runnerDone = await stat(join(reportDir, "runner.exit")).then(
      () => true,
      () => false,
    );
    // Observe beyond the 60-second SLO grace period plus the two-minute firing delay.
    if (
      runnerDone &&
      (!sample.firstReceived ||
        Date.now() - sample.firstReceived.getTime() >= 215_000)
    )
      break;
    await wait(sample.firstReceived ? 3_000 : 5_000);
  }
  emit("vps.totals", await totals());
} catch {
  console.error("VPS diagnostics failed. No connection details shown.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
