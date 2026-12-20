import type pg from "pg";

export interface QueueMetrics {
  waitingJobs: number;
  oldestWaitingSeconds: number;
  resultLatencyP50Seconds: number | null;
  resultLatencyP95Seconds: number | null;
  sloEligible: number;
  sloWithinTarget: number;
}

export async function readQueueMetrics(
  pool: pg.Pool,
  now = new Date(),
): Promise<QueueMetrics> {
  const { rows } = await pool.query<QueueMetrics>(
    `WITH waiting AS (
       SELECT
         count(*)::double precision AS "waitingJobs",
         GREATEST(
           0,
           EXTRACT(EPOCH FROM ($1::timestamptz - min(created_at)))
         )::double precision AS "oldestWaitingSeconds"
       FROM leetkob.judge_jobs
       WHERE status = 'queued'
     ),
     recent_latencies AS (
       SELECT EXTRACT(EPOCH FROM (r.completed_at - s.submitted_at)) AS seconds
       FROM leetkob.judge_results r
       JOIN leetkob.submissions s USING (submission_id)
       WHERE r.completed_at > $1::timestamptz - INTERVAL '15 minutes'
         AND r.completed_at <= $1::timestamptz
         AND r.completed_at >= s.submitted_at
     ),
     latency AS (
       SELECT
         percentile_cont(0.50) WITHIN GROUP (ORDER BY seconds) AS "resultLatencyP50Seconds",
         percentile_cont(0.95) WITHIN GROUP (ORDER BY seconds) AS "resultLatencyP95Seconds"
       FROM recent_latencies
     ),
     slo AS (
       SELECT
         count(*)::double precision AS "sloEligible",
         (count(*) FILTER (
           WHERE r.completed_at >= s.submitted_at
             AND r.completed_at <= s.submitted_at + INTERVAL '60 seconds'
         ))::double precision AS "sloWithinTarget"
       FROM leetkob.submissions s
       LEFT JOIN leetkob.judge_results r USING (submission_id)
       WHERE s.submitted_at > $1::timestamptz - INTERVAL '16 minutes'
         AND s.submitted_at <= $1::timestamptz - INTERVAL '60 seconds'
     )
     SELECT waiting.*, latency.*, slo.*
     FROM waiting CROSS JOIN latency CROSS JOIN slo`,
    [now],
  );

  return rows[0];
}
