import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import { reviewCandidates } from "./ta-review.query.js";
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
  lock = false,
) {
  const lab = await client.query<{ class_id: string }>(
    `SELECT class_id FROM leetkob.labs WHERE lab_id=$1${lock ? " FOR SHARE" : ""}`,
    [labId],
  );
  if (!lab.rows[0]) throw new ReviewError("not-found");
  const user = await client.query<{ role: string }>(
    `SELECT role FROM leetkob.users WHERE user_id=$1${lock ? " FOR SHARE" : ""}`,
    [actorId],
  );
  if (user.rows[0]?.role !== "ta") throw new ReviewError("forbidden");
  const member = await client.query(
    `SELECT user_id FROM leetkob.class_memberships WHERE class_id=$1 AND user_id=$2${lock ? " FOR SHARE" : ""}`,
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
    reviewCandidates + "SELECT * FROM active WHERE review_id=$2",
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
    "SELECT version,previous_verdict,verdict,evidence,reason,actor_id,decided_at FROM leetkob.review_events WHERE review_id=$1 ORDER BY version",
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
          reviewCandidates + "SELECT count(*)::int AS total FROM active",
          [labId],
        );
        const rows = await client.query<Row>(
          reviewCandidates +
            `SELECT review_id,submission_id,submitted_at,constraint_id,constraint_text,deduction_units,verdict,proposal,origin,selected,decided,decision_verdict
          FROM active ORDER BY submitted_at,review_id COLLATE "C" LIMIT $2 OFFSET $3`,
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
          reviewCandidates +
            "SELECT count(*)::int AS total FROM active WHERE selected AND NOT COALESCE(decided,false)",
          [labId],
        );
        const rows = await client.query<Row>(
          reviewCandidates +
            `SELECT review_id,submission_id,submitted_at,constraint_id,constraint_text,deduction_units,verdict,proposal,origin,selected
      FROM active WHERE selected AND NOT COALESCE(decided,false) ORDER BY submitted_at,review_id COLLATE "C" LIMIT $2 OFFSET $3`,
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
        await authorize(client, labId, actorId, true);
        await client.query(
          "SELECT constraint_id FROM leetkob.constraints WHERE lab_id=$1 FOR SHARE",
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
          `INSERT INTO leetkob.review_decisions(review_id,submission_id,constraint_id,revision,version,verdict,evidence,reason,actor_id)
      VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9) ON CONFLICT(review_id) DO UPDATE SET revision=EXCLUDED.revision,version=EXCLUDED.version,
      verdict=EXCLUDED.verdict,evidence=EXCLUDED.evidence,reason=EXCLUDED.reason,actor_id=EXCLUDED.actor_id,decided_at=clock_timestamp() RETURNING decided_at`,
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
          `INSERT INTO leetkob.review_events(review_id,version,revision,previous_verdict,verdict,evidence,reason,actor_id,decided_at)
       VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)`,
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
  };
}
