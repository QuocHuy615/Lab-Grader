import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { withTransaction } from "../db/pool.js";
import type { FailureReason, JobClaim, WorkerQueue } from "./worker.types.js";
import { validateJudgeResult } from "./worker.validation.js";
import { validateConstraintCheck } from "../checker/hard-rules.validation.js";
import type { ConstraintText } from "../checker/hard-rules.js";
import { validateSemanticSnapshot } from "../checker/semantic.persistence.js";

export async function loadModelContext(
  pool: Pick<Pool, "query">,
  submissionId: string,
) {
  const found = await pool.query<{
    lab_id: string;
    statement: string;
    email: string;
  }>(
    `SELECT
       s.lab_id,
       l.statement,
       u.email
     FROM leetkob.submissions s
       JOIN leetkob.labs l USING (lab_id)
       JOIN leetkob.users u ON u.user_id = s.student_id
     WHERE s.submission_id = $1`,
    [submissionId],
  );
  const row = found.rows[0];
  if (!row) throw new Error("Model context is unavailable.");
  return {
    labId: row.lab_id,
    statement: row.statement,
    identities: [row.email, row.email.split("@")[0]!],
  };
}

export function createModelAllowance(pool: Pool, labId: string, limit: number) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 10000)
    throw new RangeError("Invalid model call allowance.");
  return async () => {
    const reserved = await pool.query(
      `INSERT INTO leetkob.model_lab_usage (lab_id, calls)
       VALUES ($1, 1)
       ON CONFLICT (lab_id) DO UPDATE
       SET
         calls = leetkob.model_lab_usage.calls + 1
       WHERE leetkob.model_lab_usage.calls < $2
       RETURNING calls`,
      [labId, limit],
    );
    return reserved.rowCount === 1;
  };
}

export async function loadConstraintContext(
  pool: Pick<Pool, "query">,
  submissionId: string,
) {
  const found = await pool.query<{
    source: string;
    constraints: ConstraintText[];
  }>(
    `SELECT
       s.source,
       COALESCE(
         (
           SELECT jsonb_agg(
               jsonb_build_object('constraintId', c.constraint_id, 'text', c.text)
               ORDER BY
                 c.position
             )
           FROM leetkob.constraints c
           WHERE c.lab_id = s.lab_id
         ),
         '[]'::jsonb
       ) AS constraints
     FROM leetkob.submissions s
     WHERE s.submission_id = $1`,
    [submissionId],
  );
  if (!found.rows[0]) throw new Error("Constraint context is unavailable.");
  return found.rows[0];
}

export function validateLease(leaseMs: number) {
  if (!Number.isInteger(leaseMs) || leaseMs < 100 || leaseMs > 300_000)
    throw new RangeError(
      "Lease must be an integer from 100 to 300000 milliseconds.",
    );
}
const reasons: readonly FailureReason[] = [
  "judge-error",
  "invalid-result",
  "job-timeout",
  "lease-expired",
];

export function createPostgresWorkerQueue(pool: Pool): WorkerQueue {
  return {
    async claim(leaseMs) {
      validateLease(leaseMs);
      return withTransaction(pool, async (client) => {
        // Bounded cleanup. Terminal claims cannot be reclaimed indefinitely.
        await client.query(`UPDATE leetkob.judge_jobs
         SET
           status = 'failed',
           claim_token = NULL,
           lease_until = NULL,
           last_error = 'lease-expired'
         WHERE job_id IN (
             SELECT job_id
             FROM leetkob.judge_jobs
             WHERE status = 'running'
               AND lease_until <= clock_timestamp()
               AND attempts >= 3
             ORDER BY
               lease_until,
               job_id
             LIMIT 100
             FOR UPDATE
               SKIP LOCKED
           )`);
        const token = randomUUID();
        const claimed = await client.query<{
          job_id: string;
          submission_id: string;
          attempts: number;
          traceparent: string | null;
          created_at: Date;
        }>(
          `UPDATE leetkob.judge_jobs
           SET
             status = 'running',
             attempts = attempts + 1,
             claim_token = $1,
             lease_until = clock_timestamp() + $2 * interval '1 millisecond',
             last_error = NULL
           WHERE job_id = (
               SELECT job_id
               FROM leetkob.judge_jobs
               WHERE attempts < 3
                 AND available_at <= clock_timestamp()
                 AND (
                   status = 'queued'
                   OR (
                     status = 'running'
                     AND lease_until <= clock_timestamp()
                   )
                 )
               ORDER BY
                 created_at,
                 job_id
               LIMIT 1
               FOR UPDATE
                 SKIP LOCKED
             )
           RETURNING job_id,
             submission_id,
             attempts,
             traceparent,
             created_at`,
          [token, leaseMs],
        );
        const row = claimed.rows[0];
        if (!row) return undefined;
        const payload = await client.query<{
          source: string;
          language: "cpp17";
          cpu_time_seconds: number;
          memory_limit_mb: number;
          tests: { position: number; input: string; expectedOutput: string }[];
        }>(
          `SELECT
             s.source,
             s.language,
             l.cpu_time_seconds,
             l.memory_limit_mb,
             (
               SELECT jsonb_agg(
                 jsonb_build_object(
                   'position', t.position,
                   'input', t.input,
                   'expectedOutput', t.expected_output
                 )
                 ORDER BY t.position
               )
               FROM leetkob.test_cases t
               WHERE t.lab_id = s.lab_id
             ) AS tests
           FROM leetkob.submissions s
           JOIN leetkob.labs l USING (lab_id)
           WHERE s.submission_id = $1`,
          [row.submission_id],
        );
        const data = payload.rows[0];
        if (!data || !data.tests?.length)
          throw new Error("Judge payload is unavailable.");
        return {
          jobId: row.job_id,
          token,
          attempt: row.attempts,
          traceparent: row.traceparent ?? undefined,
          queuedAt: row.created_at,
          payload: {
            submissionId: row.submission_id,
            language: data.language,
            source: data.source,
            limits: {
              cpuTimeSeconds: data.cpu_time_seconds,
              memoryLimitMb: data.memory_limit_mb,
            },
            tests: data.tests,
          },
        };
      });
    },

    async renew(claim, leaseMs) {
      validateLease(leaseMs);
      return withTransaction(pool, async (client) => {
        await client.query(
          `SELECT job_id
           FROM leetkob.judge_jobs
           WHERE job_id = $1
           FOR UPDATE`,
          [claim.jobId],
        );
        const result = await client.query(
          `UPDATE leetkob.judge_jobs
           SET lease_until = clock_timestamp() + $3 * interval '1 millisecond'
           WHERE job_id = $1
             AND claim_token = $2
             AND status = 'running'
             AND lease_until > clock_timestamp()`,
          [claim.jobId, claim.token, leaseMs],
        );
        return result.rowCount === 1;
      });
    },

    async complete(claim: JobClaim, value, checked) {
      return withTransaction(pool, async (client) => {
        const job = await client.query<{ submission_id: string }>(
          `SELECT submission_id
           FROM leetkob.judge_jobs
           WHERE job_id = $1
             AND claim_token = $2
             AND status = 'running'
             AND lease_until > clock_timestamp()
           FOR UPDATE`,
          [claim.jobId, claim.token],
        );
        if (!job.rows[0]) return false;
        const submissionId = job.rows[0].submission_id;
        const tests = await client.query<{ position: number }>(
          `SELECT t.position
           FROM leetkob.test_cases t
             JOIN leetkob.submissions s USING (lab_id)
           WHERE s.submission_id = $1
           ORDER BY
             t.position`,
          [submissionId],
        );
        const result = validateJudgeResult(
          value,
          tests.rows.map((row) => row.position),
        );
        let hardRules;
        let semanticReview;
        if (checked !== undefined) {
          if (result.verdict !== "AC")
            throw new Error("Invalid constraint report.");
          // Lock the lab and existing constraints against concurrent edits until
          // completion. Expensive AST work always runs outside this transaction.
          await client.query(
            `SELECT l.lab_id
             FROM leetkob.labs l
               JOIN leetkob.submissions s USING (lab_id)
             WHERE s.submission_id = $1
             FOR SHARE OF
               l`,
            [submissionId],
          );
          await client.query(
            `SELECT c.constraint_id
             FROM leetkob.constraints c
               JOIN leetkob.submissions s USING (lab_id)
             WHERE s.submission_id = $1
             FOR SHARE OF
               c`,
            [submissionId],
          );
          const context = await loadConstraintContext(client, submissionId);
          hardRules = validateConstraintCheck(
            checked,
            context.source,
            context.constraints,
          );
          if (hardRules.semantic) {
            const modelContext = await loadModelContext(client, submissionId);
            semanticReview = validateSemanticSnapshot(
              hardRules.semantic,
              context.source,
              context.constraints,
              modelContext.statement,
              modelContext.identities,
            );
            // Keep the existing hard-rule JSON envelope backward compatible.
            delete hardRules.semantic;
          }
        }
        // Recheck time after acquiring the lock and loading/validating the result.
        const finished = await client.query(
          `UPDATE leetkob.judge_jobs
           SET status = 'completed',
               claim_token = NULL,
               lease_until = NULL,
               last_error = NULL
           WHERE job_id = $1
             AND claim_token = $2
             AND status = 'running'
             AND lease_until > clock_timestamp()`,
          [claim.jobId, claim.token],
        );
        if (!finished.rowCount) return false;
        await client.query(
          `INSERT INTO
             leetkob.judge_results (job_id, submission_id, verdict, tests, hard_rules, semantic_review)
           VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb)`,
          [
            claim.jobId,
            submissionId,
            result.verdict,
            JSON.stringify(result.tests),
            hardRules === undefined ? null : JSON.stringify(hardRules),
            semanticReview === undefined
              ? null
              : JSON.stringify(semanticReview),
          ],
        );
        return true;
      });
    },

    async fail(claim, reason) {
      if (!reasons.includes(reason))
        throw new RangeError("Unknown worker failure reason.");
      return withTransaction(pool, async (client) => {
        await client.query(
          `SELECT job_id
           FROM leetkob.judge_jobs
           WHERE job_id = $1
           FOR UPDATE`,
          [claim.jobId],
        );
        const result = await client.query(
          `UPDATE leetkob.judge_jobs
           SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'queued' END,
               claim_token = NULL,
               lease_until = NULL,
               last_error = $3,
               available_at = clock_timestamp() + interval '1 second'
           WHERE job_id = $1
             AND claim_token = $2
             AND status = 'running'
             AND lease_until > clock_timestamp()`,
          [claim.jobId, claim.token, reason],
        );
        return result.rowCount === 1;
      });
    },
  };
}
