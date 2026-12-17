import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import { countedSubmissions, reviewCandidates } from "./ta-review.query.js";
import {
  ReviewError,
  type TaReviewStore,
  type ReviewDetail,
  type ReviewProposal,
  type ReviewDecision,
  type ReviewEvidence,
} from "./ta-review.types.js";
import { validateReviewDecision } from "./ta-review.validation.js";

interface Row {
  review_id: string;
  submission_id: string;
  submitted_at: Date;
  source: string;
  constraint_id: string;
  constraint_text: string;
  deduction_units: number;
  verdict: ReviewProposal["verdict"];
  proposal: {
    evidence: ReviewEvidence[];
    reason: string;
    explanation?: string;
  };
  origin: ReviewProposal["origin"];
  selected: boolean;
  revision: string;
  version: number;
  decided: boolean | null;
  decision_verdict: "pass" | "violation" | null;
  decision_evidence: ReviewEvidence[] | null;
  decision_reason: string | null;
  actor_id: string | null;
  decided_at: Date | null;
}

async function authorize(
  client: Pool | PoolClient,
  labId: string,
  actorId: string,
  labLock?: "FOR SHARE" | "FOR UPDATE",
) {
  const permissionLock = labLock ? "FOR SHARE" : "";
  const lab = await client.query<{ class_id: string }>(
    `SELECT class_id
     FROM leetkob.labs
     WHERE lab_id = $1
     ${labLock ?? ""}`,
    [labId],
  );
  if (!lab.rows[0]) throw new ReviewError("not-found");

  const user = await client.query<{ role: string }>(
    `SELECT role
     FROM leetkob.users
     WHERE user_id = $1
     ${permissionLock}`,
    [actorId],
  );
  if (user.rows[0]?.role !== "ta") throw new ReviewError("forbidden");

  const member = await client.query(
    `SELECT user_id
     FROM leetkob.class_memberships
     WHERE class_id = $1
       AND user_id = $2
     ${permissionLock}`,
    [lab.rows[0].class_id, actorId],
  );
  if (!member.rowCount) throw new ReviewError("forbidden");
}

function proposal(row: Row): ReviewProposal {
  if (
    !["pass", "violation", "unsure"].includes(row.verdict) ||
    !Array.isArray(row.proposal.evidence) ||
    typeof row.proposal.reason !== "string"
  )
    throw new Error("Invalid stored review proposal.");
  return {
    reviewId: row.review_id,
    submissionId: row.submission_id,
    submittedAt: row.submitted_at.toISOString(),
    constraintId: row.constraint_id,
    constraintText: row.constraint_text,
    deduction: row.deduction_units / 100,
    verdict: row.verdict,
    evidence: row.proposal.evidence.map((e) => ({
      line: e.line,
      text: e.text,
    })),
    reason: row.proposal.reason,
    explanation: row.proposal.explanation ?? "",
    origin: row.origin,
    sampledPass: row.verdict === "pass" && row.selected,
  };
}

function decision(row: {
  verdict: "pass" | "violation";
  evidence: ReviewEvidence[];
  reason: string;
  actor_id: string;
  decided_at: Date;
}): ReviewDecision {
  return {
    verdict: row.verdict,
    evidence: row.evidence,
    reason: row.reason,
    actorId: row.actor_id,
    decidedAt: row.decided_at.toISOString(),
  };
}

async function rowById(client: PoolClient, labId: string, id: string) {
  const result = await client.query<Row>(
    `${reviewCandidates}
     SELECT *
     FROM active
     WHERE review_id = $2`,
    [labId, id],
  );
  if (!result.rows[0]) throw new ReviewError("not-found");
  return result.rows[0];
}

async function detail(
  client: PoolClient,
  labId: string,
  id: string,
): Promise<ReviewDetail> {
  const row = await rowById(client, labId, id);
  const events = await client.query<{
    version: number;
    previous_verdict: ReviewDetail["verdict"];
    verdict: "pass" | "violation";
    evidence: ReviewEvidence[];
    reason: string;
    actor_id: string;
    decided_at: Date;
  }>(
    `SELECT
       version,
       previous_verdict,
       verdict,
       evidence,
       reason,
       actor_id,
       decided_at
     FROM leetkob.review_events
     WHERE review_id = $1
     ORDER BY
       version`,
    [id],
  );
  return {
    ...proposal(row),
    source: row.source,
    revision: row.revision,
    version: row.version,
    status: row.decided ? "completed" : "pending",
    decision: row.decided
      ? decision({
          verdict: row.decision_verdict!,
          evidence: row.decision_evidence!,
          reason: row.decision_reason!,
          actor_id: row.actor_id!,
          decided_at: row.decided_at!,
        })
      : null,
    history: events.rows.map((e) => ({
      version: e.version,
      previousVerdict: e.previous_verdict,
      decision: decision(e),
    })),
  };
}

export function createPostgresReviewStore(pool: Pool): TaReviewStore {
  return {
    assertAccess: (labId, actorId) => authorize(pool, labId, actorId),
    async listAll(labId, actorId, { page, pageSize }) {
      return withTransaction(pool, async (client) => {
        await client.query(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
        );
        await authorize(client, labId, actorId);

        const count = await client.query<{ total: number }>(
          `${reviewCandidates}
           SELECT count(*)::int AS total
           FROM active`,
          [labId],
        );
        const rows = await client.query<Row>(
          `${reviewCandidates}
           SELECT
             review_id,
             submission_id,
             submitted_at,
             constraint_id,
             constraint_text,
             deduction_units,
             verdict,
             proposal,
             origin,
             selected,
             decided,
             decision_verdict
           FROM active
           ORDER BY submitted_at, review_id COLLATE "C"
           LIMIT $2
           OFFSET $3`,
          [labId, pageSize, (page - 1) * pageSize],
        );

        const total = count.rows[0]!.total;
        return {
          labId,
          items: rows.rows.map((row) => ({
            ...proposal(row),
            status: row.decided ? ("completed" as const) : ("pending" as const),
            decisionVerdict: row.decided
              ? (row.decision_verdict ?? null)
              : null,
          })),
          pagination: {
            page,
            pageSize,
            total,
            nextPage:
              (page - 1) * pageSize + rows.rowCount! < total ? page + 1 : null,
          },
        };
      });
    },

    async list(labId, actorId, { page, pageSize }) {
      return withTransaction(pool, async (client) => {
        await client.query(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
        );
        await authorize(client, labId, actorId);

        const count = await client.query<{ total: number }>(
          `${reviewCandidates}
           SELECT count(*)::int AS total
           FROM active
           WHERE selected
             AND NOT COALESCE(decided, false)`,
          [labId],
        );
        const rows = await client.query<Row>(
          `${reviewCandidates}
           SELECT
             review_id,
             submission_id,
             submitted_at,
             constraint_id,
             constraint_text,
             deduction_units,
             verdict,
             proposal,
             origin,
             selected
           FROM active
           WHERE selected
             AND NOT COALESCE(decided, false)
           ORDER BY submitted_at, review_id COLLATE "C"
           LIMIT $2
           OFFSET $3`,
          [labId, pageSize, (page - 1) * pageSize],
        );

        const total = count.rows[0]!.total;
        return {
          labId,
          items: rows.rows.map((row) => ({
            ...proposal(row),
            status: "pending" as const,
          })),
          pagination: {
            page,
            pageSize,
            total,
            nextPage:
              (page - 1) * pageSize + rows.rowCount! < total ? page + 1 : null,
          },
        };
      });
    },

    async detail(labId, id, actorId) {
      return withTransaction(pool, async (client) => {
        await client.query(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
        );
        await authorize(client, labId, actorId);
        return detail(client, labId, id);
      });
    },

    async decide(labId, id, actorId, value) {
      const input = validateReviewDecision(value);
      return withTransaction(pool, async (client) => {
        await authorize(client, labId, actorId, "FOR SHARE");
        await client.query(
          `SELECT constraint_id
           FROM leetkob.constraints
           WHERE lab_id = $1
           FOR SHARE`,
          [labId],
        );
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1,731314))",
          [id],
        );
        const row = await rowById(client, labId, id);
        if (
          row.version !== input.expectedVersion ||
          row.revision !== input.expectedRevision
        )
          throw new ReviewError("conflict");
        const lines = row.source.split(/\r\n|\n|\r/);
        if (input.evidence.some((e) => e.text !== lines[e.line - 1]))
          throw new ReviewError("invalid-request");
        const nextVersion = row.version + 1;
        const saved = await client.query<{ decided_at: Date }>(
          `INSERT INTO leetkob.review_decisions (
               review_id,
               submission_id,
               constraint_id,
               revision,
               version,
               verdict,
               evidence,
               reason,
               actor_id
             )
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
           ON CONFLICT (review_id) DO UPDATE
           SET
             revision = EXCLUDED.revision,
             version = EXCLUDED.version,
             verdict = EXCLUDED.verdict,
             evidence = EXCLUDED.evidence,
             reason = EXCLUDED.reason,
             actor_id = EXCLUDED.actor_id,
             decided_at = clock_timestamp()
           RETURNING decided_at`,
          [
            id,
            row.submission_id,
            row.constraint_id,
            row.revision,
            nextVersion,
            input.verdict,
            JSON.stringify(input.evidence),
            input.reason,
            actorId,
          ],
        );
        await client.query(
          `INSERT INTO leetkob.review_events (
               review_id,
               version,
               revision,
               previous_verdict,
               verdict,
               evidence,
               reason,
               actor_id,
               decided_at
             )
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)`,
          [
            id,
            nextVersion,
            row.revision,
            row.decided ? row.decision_verdict : row.verdict,
            input.verdict,
            JSON.stringify(input.evidence),
            input.reason,
            actorId,
            saved.rows[0]!.decided_at,
          ],
        );
        return detail(client, labId, id);
      });
    },

    async publish(labId, actorId) {
      return withTransaction(pool, async (client) => {
        await authorize(client, labId, actorId, "FOR UPDATE");

        const labRes = await client.query<{
          deadline: Date;
          max_score_units: number;
          published_at: Date | null;
        }>(
          `SELECT
             deadline,
             max_score_units,
             published_at
           FROM leetkob.labs
           WHERE lab_id = $1`,
          [labId],
        );
        const lab = labRes.rows[0];
        if (!lab) throw new ReviewError("not-found");

        if (lab.deadline.getTime() > Date.now()) {
          throw new ReviewError(
            "conflict",
            "Chưa đến hạn nộp bài, không thể công bố điểm.",
          );
        }

        if (lab.published_at) {
          const existingCount = await client.query<{ total: number }>(
            `SELECT count(*)::int AS total
             FROM leetkob.published_grades
             WHERE lab_id = $1`,
            [labId],
          );

          return {
            labId,
            publishedAt: lab.published_at.toISOString(),
            gradedCount: existingCount.rows[0]?.total ?? 0,
            alreadyPublished: true,
          };
        }

        const countedRes = await client.query<{
          student_id: string;
          submission_id: string;
          status: string | null;
          verdict: "AC" | "WA" | "TLE" | "MLE" | "RE" | "CE" | null;
        }>(
          `WITH latest AS (${countedSubmissions})
           SELECT
             s.student_id,
             s.submission_id,
             j.status,
             r.verdict
           FROM latest s
           LEFT JOIN leetkob.judge_jobs j USING (submission_id)
           LEFT JOIN leetkob.judge_results r
             ON r.submission_id = s.submission_id
             AND r.job_id = j.job_id`,
          [labId],
        );
        if (
          countedRes.rows.some(
            (submission) =>
              submission.status !== "completed" || submission.verdict === null,
          )
        ) {
          throw new ReviewError(
            "conflict",
            "Vẫn còn bài nộp được tính điểm chưa có kết quả chấm.",
          );
        }

        const pendingRes = await client.query<{ pending: number }>(
          `${reviewCandidates}
           SELECT count(*)::int AS pending
           FROM active
           WHERE NOT COALESCE(decided, false)
             AND (verdict IN ('violation', 'unsure') OR selected)`,
          [labId],
        );
        if ((pendingRes.rows[0]?.pending ?? 0) > 0) {
          throw new ReviewError(
            "conflict",
            "Vẫn còn bài nộp chưa thẩm định xong trong hàng chờ.",
          );
        }

        const now = new Date();

        for (const sub of countedRes.rows) {
          const baseScoreUnits = sub.verdict === "AC" ? lab.max_score_units : 0;

          const violationsRes = await client.query<{
            constraint_id: string;
            constraint_text: string;
            deduction_units: number;
            reason: string;
            evidence: unknown;
          }>(
            `SELECT
               rd.constraint_id,
               c.text AS constraint_text,
               c.deduction_units,
               rd.reason,
               rd.evidence
             FROM leetkob.review_decisions rd
             JOIN leetkob.constraints c
               ON c.lab_id = $1
               AND c.constraint_id = rd.constraint_id
             WHERE rd.submission_id = $2
               AND rd.verdict = 'violation'
             ORDER BY c.position`,
            [labId, sub.submission_id],
          );

          const deductionUnits = violationsRes.rows.reduce(
            (sum, v) => sum + v.deduction_units,
            0,
          );
          const finalScoreUnits = Math.max(0, baseScoreUnits - deductionUnits);
          const violations = violationsRes.rows.map((v) => ({
            constraintId: v.constraint_id,
            constraintText: v.constraint_text,
            deduction: v.deduction_units / 100,
            reason: v.reason,
            evidence: Array.isArray(v.evidence)
              ? v.evidence.map((e) => ({
                  line: e.line,
                  text: e.text,
                }))
              : [],
          }));

          await client.query(
            `INSERT INTO leetkob.published_grades (
               lab_id,
               user_id,
               submission_id,
               max_score_units,
               base_score_units,
               deduction_units,
               final_score_units,
               verdict,
               violations,
               published_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
             ON CONFLICT (lab_id, user_id) DO NOTHING`,
            [
              labId,
              sub.student_id,
              sub.submission_id,
              lab.max_score_units,
              baseScoreUnits,
              deductionUnits,
              finalScoreUnits,
              sub.verdict,
              JSON.stringify(violations),
              now,
            ],
          );
        }

        await client.query(
          `UPDATE leetkob.labs
           SET published_at = $2,
               published_by = $3
           WHERE lab_id = $1`,
          [labId, now, actorId],
        );

        return {
          labId,
          publishedAt: now.toISOString(),
          gradedCount: countedRes.rows.length,
          alreadyPublished: false,
        };
      });
    },
  };
}
