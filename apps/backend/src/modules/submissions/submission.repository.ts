import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import { validateJudgeResult } from "../../worker/worker.validation.js";
import {
  SubmissionError,
  type SubmissionReceipt,
  type SubmissionStore,
  type SubmissionView,
} from "./submission.types.js";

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
    `SELECT class_id, opens_at, deadline FROM leetkob.labs WHERE lab_id = $1${lock ? " FOR SHARE" : ""}`,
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
    `SELECT role FROM leetkob.users WHERE user_id = $1${lock ? " FOR SHARE" : ""}`,
    [actorId],
  );
  if (user.rows[0]?.role !== "student") throw new SubmissionError("forbidden");
  const member = await db.query(
    `SELECT user_id FROM leetkob.class_memberships WHERE class_id = $1 AND user_id = $2${lock ? " FOR SHARE" : ""}`,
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
           VALUES ($1, $2, $3, $4, $5) RETURNING submission_id, lab_id, language, submitted_at`,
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
          "INSERT INTO leetkob.judge_jobs (submission_id, created_at) VALUES ($1, $2)",
          [row.submission_id, input.receivedAt],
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
        }
      >(
        `SELECT s.submission_id, s.lab_id, s.language, s.submitted_at, j.status,
          (u.role = 'student' AND EXISTS (
            SELECT 1 FROM leetkob.class_memberships m WHERE m.class_id = l.class_id AND m.user_id = s.student_id
          )) AS allowed, r.verdict AS result_verdict, r.tests AS result_tests,
          ARRAY(SELECT t.position FROM leetkob.test_cases t WHERE t.lab_id=s.lab_id ORDER BY t.position) AS test_positions
         FROM leetkob.submissions s JOIN leetkob.judge_jobs j USING (submission_id)
         JOIN leetkob.labs l USING (lab_id) JOIN leetkob.users u ON u.user_id = s.student_id
         LEFT JOIN leetkob.judge_results r ON r.submission_id=s.submission_id AND r.job_id=j.job_id
         WHERE s.submission_id = $1 AND s.student_id = $2`,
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
      return view;
    },
  };
}
