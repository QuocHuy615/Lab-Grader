import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import { validateJudgeResult } from "../../worker/worker.validation.js";
import {
  SubmissionError,
  type PublishedGradeView,
  type PublishedGradeViolation,
  type SubmissionHistoryItem,
  type SubmissionReceipt,
  type SubmissionStore,
  type SubmissionView,
} from "./submission.types.js";

function toPublishedGrade(row: {
  pg_max_score_units: number | null;
  pg_base_score_units: number | null;
  pg_deduction_units: number | null;
  pg_final_score_units: number | null;
  pg_published_at: Date | null;
  pg_violations: unknown;
}): PublishedGradeView | undefined {
  if (
    row.pg_max_score_units === null ||
    row.pg_base_score_units === null ||
    row.pg_deduction_units === null ||
    row.pg_final_score_units === null ||
    !row.pg_published_at
  ) {
    return undefined;
  }
  return {
    maxScore: row.pg_max_score_units / 100,
    baseScore: row.pg_base_score_units / 100,
    totalDeduction: row.pg_deduction_units / 100,
    finalScore: row.pg_final_score_units / 100,
    publishedAt: row.pg_published_at.toISOString(),
    violations: Array.isArray(row.pg_violations)
      ? (row.pg_violations as PublishedGradeViolation[])
      : [],
  };
}

interface LabWindow {
  class_id: string;
  opens_at: Date;
  deadline: Date;
}

interface ReceiptRow {
  submission_id: string;
  lab_id: string;
  language: "cpp17";
  submitted_at: Date;
  status: SubmissionReceipt["status"];
}

function receipt(row: ReceiptRow): SubmissionReceipt {
  return {
    submissionId: row.submission_id,
    labId: row.lab_id,
    language: row.language,
    status: row.status,
    submittedAt: row.submitted_at.toISOString(),
  };
}

async function labWindow(db: Pool | PoolClient, labId: string, lock: boolean) {
  const result = await db.query<LabWindow>(
    `SELECT class_id, opens_at, deadline
     FROM leetkob.labs
     WHERE lab_id = $1
     ${lock ? "FOR SHARE" : ""}`,
    [labId],
  );
  if (!result.rows[0]) throw new SubmissionError("not-found");
  return result.rows[0];
}

async function authorize(
  db: Pool | PoolClient,
  classId: string,
  actorId: string,
  lock: boolean,
) {
  const user = await db.query<{ role: string }>(
    `SELECT role
     FROM leetkob.users
     WHERE user_id = $1
     ${lock ? "FOR SHARE" : ""}`,
    [actorId],
  );
  if (user.rows[0]?.role !== "student") throw new SubmissionError("forbidden");

  const member = await db.query(
    `SELECT user_id
     FROM leetkob.class_memberships
     WHERE class_id = $1
       AND user_id = $2
     ${lock ? "FOR SHARE" : ""}`,
    [classId, actorId],
  );
  if (!member.rowCount) throw new SubmissionError("forbidden");
}

export function createPostgresSubmissionStore(pool: Pool): SubmissionStore {
  return {
    async assertCanSubmit(labId, actorId) {
      const lab = await labWindow(pool, labId, false);
      await authorize(pool, lab.class_id, actorId, false);
    },
    async enqueue(input) {
      return withTransaction(pool, async (client) => {
        // Lock lab -> actor -> membership. No code execution or external calls here.
        const lab = await labWindow(client, input.labId, true);
        await authorize(client, lab.class_id, input.actorId, true);
        const received = input.receivedAt.getTime();
        if (
          !Number.isFinite(received) ||
          received < lab.opens_at.getTime() ||
          received >= lab.deadline.getTime()
        )
          throw new SubmissionError("conflict");
        const inserted = await client.query<Omit<ReceiptRow, "status">>(
          `INSERT INTO leetkob.submissions (lab_id, student_id, language, source, submitted_at)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING submission_id,
             lab_id,
             language,
             submitted_at`,
          [
            input.labId,
            input.actorId,
            input.language,
            input.source,
            input.receivedAt,
          ],
        );
        const row = inserted.rows[0];
        await client.query(
          `INSERT INTO leetkob.judge_jobs (submission_id, created_at, traceparent)
           VALUES ($1, $2, $3)`,
          [row.submission_id, input.receivedAt, input.traceparent ?? null],
        );
        return receipt({ ...row, status: "queued" });
      });
    },

    async getOwn(submissionId, actorId) {
      // One database snapshot checks ownership, fresh role/membership and status.
      const result = await pool.query<
        ReceiptRow & {
          allowed: boolean;
          result_verdict: unknown;
          result_tests: unknown;
          test_positions: number[];
          pg_max_score_units: number | null;
          pg_base_score_units: number | null;
          pg_deduction_units: number | null;
          pg_final_score_units: number | null;
          pg_published_at: Date | null;
          pg_violations: unknown;
        }
      >(
        `SELECT
           s.submission_id,
           s.lab_id,
           s.language,
           s.submitted_at,
           j.status,
           (
             u.role = 'student'
             AND EXISTS (
               SELECT 1
               FROM leetkob.class_memberships m
               WHERE m.class_id = l.class_id
                 AND m.user_id = s.student_id
             )
           ) AS allowed,
           r.verdict AS result_verdict,
           r.tests AS result_tests,
           ARRAY(
             SELECT t.position
             FROM leetkob.test_cases t
             WHERE t.lab_id = s.lab_id
             ORDER BY
               t.position
           ) AS test_positions,
           pg.max_score_units AS pg_max_score_units,
           pg.base_score_units AS pg_base_score_units,
           pg.deduction_units AS pg_deduction_units,
           pg.final_score_units AS pg_final_score_units,
           pg.published_at AS pg_published_at,
           pg.violations AS pg_violations
         FROM leetkob.submissions s
           JOIN leetkob.judge_jobs j USING (submission_id)
           JOIN leetkob.labs l USING (lab_id)
           JOIN leetkob.users u ON u.user_id = s.student_id
           LEFT JOIN leetkob.judge_results r ON r.submission_id = s.submission_id
           AND r.job_id = j.job_id
           LEFT JOIN leetkob.published_grades pg ON pg.lab_id = s.lab_id
           AND pg.user_id = s.student_id
           AND pg.submission_id = s.submission_id
         WHERE s.submission_id = $1
           AND s.student_id = $2`,
        [submissionId, actorId],
      );
      const row = result.rows[0];
      if (!row) throw new SubmissionError("not-found");
      if (!row.allowed) throw new SubmissionError("forbidden");
      const view: SubmissionView = receipt(row);
      if (row.status === "completed")
        view.result = validateJudgeResult(
          { verdict: row.result_verdict, tests: row.result_tests },
          row.test_positions,
        );
      const publishedGrade = toPublishedGrade(row);
      if (publishedGrade) view.publishedGrade = publishedGrade;
      return view;
    },

    async listOwn({ actorId, now, labId, after }) {
      return withTransaction(pool, async (client) => {
        const user = await client.query<{ role: string }>(
          `SELECT role
           FROM leetkob.users
           WHERE user_id = $1`,
          [actorId],
        );
        if (user.rows[0]?.role !== "student")
          throw new SubmissionError("forbidden");

        if (labId) {
          const accessible = await client.query(
            `SELECT l.lab_id
             FROM leetkob.labs l
             JOIN leetkob.class_memberships m
               ON m.class_id = l.class_id
               AND m.user_id = $2
             WHERE l.lab_id = $1
               AND l.opens_at <= $3`,
            [labId, actorId, now],
          );
          if (!accessible.rowCount) throw new SubmissionError("not-found");
        }

        const result = await client.query<{
          submission_id: string;
          lab_id: string;
          lab_title: string;
          class_id: string;
          class_name: string;
          lab_deadline: Date;
          language: "cpp17";
          status: SubmissionReceipt["status"];
          submitted_at: Date;
          result_verdict: unknown;
          result_tests: unknown;
          test_positions: number[];
          is_counted: boolean;
          pg_max_score_units: number | null;
          pg_base_score_units: number | null;
          pg_deduction_units: number | null;
          pg_final_score_units: number | null;
          pg_published_at: Date | null;
          pg_violations: unknown;
        }>(
          `WITH counted AS (
             SELECT DISTINCT ON (s2.lab_id)
               s2.lab_id,
               s2.submission_id AS counted_submission_id
             FROM leetkob.submissions s2
             JOIN leetkob.labs l2 USING (lab_id)
             JOIN leetkob.class_memberships m2
               ON m2.class_id = l2.class_id
               AND m2.user_id = $1
             WHERE s2.student_id = $1
               AND l2.opens_at <= $2
               AND s2.submitted_at >= l2.opens_at
               AND s2.submitted_at < l2.deadline
               AND ($3::text IS NULL OR s2.lab_id = $3)
             ORDER BY s2.lab_id, s2.submitted_at DESC, s2.submission_no DESC
           )
           SELECT
             s.submission_id,
             s.lab_id,
             l.title AS lab_title,
             c.class_id,
             c.name AS class_name,
             l.deadline AS lab_deadline,
             s.language,
             j.status,
             s.submitted_at,
             r.verdict AS result_verdict,
             r.tests AS result_tests,
             ARRAY(
               SELECT t.position
               FROM leetkob.test_cases t
               WHERE t.lab_id = s.lab_id
               ORDER BY t.position
             ) AS test_positions,
             (ct.counted_submission_id = s.submission_id) AS is_counted,
             pg.max_score_units AS pg_max_score_units,
             pg.base_score_units AS pg_base_score_units,
             pg.deduction_units AS pg_deduction_units,
             pg.final_score_units AS pg_final_score_units,
             pg.published_at AS pg_published_at,
             pg.violations AS pg_violations
           FROM leetkob.submissions s
           JOIN leetkob.judge_jobs j USING (submission_id)
           JOIN leetkob.labs l USING (lab_id)
           JOIN leetkob.classes c USING (class_id)
           JOIN leetkob.class_memberships m
             ON m.class_id = l.class_id AND m.user_id = s.student_id
           LEFT JOIN counted ct ON ct.lab_id = s.lab_id
           LEFT JOIN leetkob.judge_results r
             ON r.submission_id = s.submission_id AND r.job_id = j.job_id
           LEFT JOIN leetkob.published_grades pg
             ON pg.lab_id = s.lab_id AND pg.user_id = s.student_id AND pg.submission_id = s.submission_id
           WHERE s.student_id = $1
             AND l.opens_at <= $2
             AND ($3::text IS NULL OR s.lab_id = $3)
             AND (
               $4::text IS NULL OR
               (s.submitted_at, s.submission_no) < (
                 SELECT a.submitted_at, a.submission_no
                 FROM leetkob.submissions a
                 WHERE a.submission_id = $4 AND a.student_id = $1
               )
             )
           ORDER BY s.submitted_at DESC, s.submission_no DESC
           LIMIT 21`,
          [actorId, now, labId ?? null, after ?? null],
        );

        const pageLimit = 20;
        const rows = result.rows.slice(0, pageLimit);
        const nowMs = now.getTime();
        const items: SubmissionHistoryItem[] = rows.map((row) => {
          const deadlineMs = row.lab_deadline.getTime();
          const labAvailability: "open" | "closed" =
            nowMs < deadlineMs ? "open" : "closed";
          const isCounted = Boolean(row.is_counted);
          const item: SubmissionHistoryItem = {
            submissionId: row.submission_id,
            labId: row.lab_id,
            labTitle: row.lab_title,
            classId: row.class_id,
            className: row.class_name,
            labDeadline: row.lab_deadline.toISOString(),
            labAvailability,
            language: row.language,
            status: row.status,
            submittedAt: row.submitted_at.toISOString(),
            isCounted,
            countedState: isCounted
              ? labAvailability === "open"
                ? "provisional"
                : "final"
              : null,
          };
          if (row.status === "completed") {
            const validated = validateJudgeResult(
              { verdict: row.result_verdict, tests: row.result_tests },
              row.test_positions,
            );
            item.verdict = validated.verdict;
          }
          const publishedGrade = toPublishedGrade(row);
          if (publishedGrade) item.publishedGrade = publishedGrade;
          return item;
        });

        return {
          items,
          nextCursor:
            result.rows.length > pageLimit
              ? items[items.length - 1].submissionId
              : null,
        };
      });
    },
  };
}
