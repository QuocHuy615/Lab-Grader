import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import type {
  AppealFailureKind,
  AppealStore,
  AppealView,
  CreateAppealInput,
  DecideAppealInput,
  DecideAppealResult,
} from "./appeal.types.js";
import type { PublishedGradeViolation } from "../submissions/submission.types.js";

const appealWindowMs = 7 * 24 * 60 * 60 * 1000;
const pageSize = 50;

interface AppealRow {
  appeal_id: string;
  submission_id: string;
  constraint_id: string;
  explanation: string;
  status: AppealView["status"];
  created_at: Date;
}

interface DecisionRow {
  decided_by: string;
  decided_at: Date;
  reason: string;
  previous_score_units: number;
  final_score_units: number;
}

const appealColumns = `a.appeal_id, a.submission_id, a.constraint_id,
  a.explanation, a.status, a.created_at, d.decided_by, d.decided_at,
  d.reason, d.previous_score_units, d.final_score_units`;
const appealWithDecision = `FROM leetkob.submission_appeals a
  JOIN leetkob.submissions s USING (submission_id)
  LEFT JOIN leetkob.submission_appeal_decisions d USING (appeal_id)`;

type AppealWithDecisionRow = AppealRow & (DecisionRow | { decided_by: null });

function view(row: AppealWithDecisionRow): AppealView {
  return {
    appealId: row.appeal_id,
    submissionId: row.submission_id,
    constraintId: row.constraint_id,
    explanation: row.explanation,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    decision:
      row.decided_by === null
        ? null
        : {
            decidedBy: row.decided_by,
            decidedAt: row.decided_at.toISOString(),
            reason: row.reason,
            previousScore: row.previous_score_units / 100,
            finalScore: row.final_score_units / 100,
          },
  };
}

async function hasClassRole(
  client: PoolClient,
  classId: string,
  actorId: string,
  role: "ta" | "student",
): Promise<boolean> {
  const member = await client.query(
    `SELECT 1
     FROM leetkob.class_memberships m
     JOIN leetkob.users u USING (user_id)
     WHERE m.class_id = $1 AND u.user_id = $2 AND u.role = $3
     FOR SHARE OF u, m`,
    [classId, actorId, role],
  );
  return member.rows.length > 0;
}

async function checkTaAccess(
  client: PoolClient,
  labId: string,
  actorId: string,
): Promise<"not-found" | "forbidden" | undefined> {
  const {
    rows: [lab],
  } = await client.query<{ class_id: string }>(
    `SELECT class_id
     FROM leetkob.labs
     WHERE lab_id = $1
     FOR SHARE`,
    [labId],
  );
  if (!lab) return "not-found";
  if (!(await hasClassRole(client, lab.class_id, actorId, "ta")))
    return "forbidden";
}

async function saveDecision(
  client: PoolClient,
  input: DecideAppealInput,
): Promise<DecideAppealResult> {
  const { labId, appealId, actorId, decision, decidedAt, reason } = input;
  const failure = await checkTaAccess(client, labId, actorId);
  if (failure) return { kind: failure };

  const {
    rows: [appeal],
  } = await client.query<AppealRow & { student_id: string }>(
    `SELECT a.*, s.student_id
     FROM leetkob.submission_appeals a
     JOIN leetkob.submissions s USING (submission_id)
     WHERE a.appeal_id = $1 AND s.lab_id = $2
     FOR UPDATE OF a`,
    [appealId, labId],
  );
  if (!appeal) return { kind: "not-found" };
  if (appeal.status !== "pending") return { kind: "conflict" };

  const {
    rows: [grade],
  } = await client.query<{
    base_score_units: number;
    deduction_units: number;
    final_score_units: number;
    violations: PublishedGradeViolation[];
  }>(
    `SELECT g.base_score_units, g.deduction_units, g.final_score_units, g.violations
     FROM leetkob.published_grades g
     JOIN leetkob.labs l USING (lab_id)
     WHERE g.lab_id = $1 AND g.user_id = $2 AND g.submission_id = $3
       AND l.published_at IS NOT NULL
     FOR UPDATE OF g`,
    [labId, appeal.student_id, appeal.submission_id],
  );
  if (!grade) return { kind: "conflict" };
  const violation = grade.violations.find(
    (entry) => entry.constraintId === appeal.constraint_id,
  );
  if (!violation) return { kind: "conflict" };

  let finalScoreUnits = grade.final_score_units;
  if (decision === "accepted") {
    const removedUnits = Math.round(violation.deduction * 100);
    if (
      !Number.isSafeInteger(removedUnits) ||
      removedUnits < 0 ||
      removedUnits > grade.deduction_units
    )
      throw new Error("Invalid deduction in published grade.");
    const remaining = grade.violations.filter(
      (entry) => entry.constraintId !== appeal.constraint_id,
    );
    const deductionUnits = grade.deduction_units - removedUnits;
    finalScoreUnits = Math.max(0, grade.base_score_units - deductionUnits);
    await client.query(
      `UPDATE leetkob.published_grades
       SET deduction_units = $4, final_score_units = $5, violations = $6::jsonb
       WHERE lab_id = $1 AND user_id = $2 AND submission_id = $3`,
      [
        labId,
        appeal.student_id,
        appeal.submission_id,
        deductionUnits,
        finalScoreUnits,
        JSON.stringify(remaining),
      ],
    );
  }

  const {
    rows: [audit],
  } = await client.query<DecisionRow>(
    `INSERT INTO leetkob.submission_appeal_decisions (
       appeal_id, decided_by, decided_at, reason, previous_score_units, final_score_units
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING decided_by, decided_at, reason, previous_score_units, final_score_units`,
    [
      appealId,
      actorId,
      decidedAt,
      reason,
      grade.final_score_units,
      finalScoreUnits,
    ],
  );
  await client.query(
    `UPDATE leetkob.submission_appeals SET status = $2 WHERE appeal_id = $1`,
    [appealId, decision],
  );
  return {
    kind: "decided",
    appeal: view({ ...appeal, ...audit, status: decision }),
  };
}

async function checkCanCreate(
  client: PoolClient,
  input: CreateAppealInput,
): Promise<AppealFailureKind | undefined> {
  const { submissionId, actorId, constraintId } = input;

  const {
    rows: [submission],
  } = await client.query<{ lab_id: string }>(
    `SELECT lab_id
     FROM leetkob.submissions
     WHERE submission_id = $1
       AND student_id = $2`,
    [submissionId, actorId],
  );
  if (!submission) return "not-found";

  const {
    rows: [lab],
  } = await client.query<{ published_at: Date | null }>(
    `SELECT l.published_at
     FROM leetkob.labs l
     JOIN leetkob.users u
       ON u.user_id = $2
     JOIN leetkob.class_memberships m
       ON m.class_id = l.class_id
       AND m.user_id = u.user_id
     WHERE l.lab_id = $1
       AND u.role = 'student'
     FOR SHARE OF l, u, m`,
    [submission.lab_id, actorId],
  );
  if (!lab) return "forbidden";

  const receivedAt = input.receivedAt.getTime();
  const publishedAt = lab.published_at?.getTime();
  if (
    publishedAt === undefined ||
    !Number.isFinite(receivedAt) ||
    receivedAt < publishedAt ||
    receivedAt >= publishedAt + appealWindowMs
  ) {
    return "conflict";
  }

  const {
    rows: [grade],
  } = await client.query<{ has_deduction: boolean }>(
    `SELECT
       violations @> jsonb_build_array(
         jsonb_build_object('constraintId', $4::text)
       ) AS has_deduction
     FROM leetkob.published_grades
     WHERE lab_id = $1
       AND user_id = $2
       AND submission_id = $3
     FOR SHARE`,
    [submission.lab_id, actorId, submissionId, constraintId],
  );
  if (!grade) return "not-found";

  const existing = await client.query(
    `SELECT 1
     FROM leetkob.submission_appeals
     WHERE submission_id = $1
       AND constraint_id = $2`,
    [submissionId, constraintId],
  );
  if (existing.rows.length > 0) return "conflict";

  return grade.has_deduction ? undefined : "not-found";
}

export function createPostgresAppealStore(pool: Pool): AppealStore {
  return {
    async create(input) {
      return withTransaction(pool, async (client) => {
        const failure = await checkCanCreate(client, input);
        if (failure) return { kind: failure };

        const {
          rows: [appeal],
        } = await client.query<{
          appeal_id: string;
          submission_id: string;
          constraint_id: string;
          explanation: string;
          status: "pending";
          created_at: Date;
        }>(
          `INSERT INTO leetkob.submission_appeals (
             submission_id,
             constraint_id,
             explanation,
             created_at
           )
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (submission_id, constraint_id)
           DO NOTHING
           RETURNING
             appeal_id,
             submission_id,
             constraint_id,
             explanation,
             status,
             created_at`,
          [
            input.submissionId,
            input.constraintId,
            input.explanation,
            input.receivedAt,
          ],
        );
        if (!appeal) return { kind: "conflict" };

        return {
          kind: "created",
          appeal: {
            appealId: appeal.appeal_id,
            submissionId: appeal.submission_id,
            constraintId: appeal.constraint_id,
            explanation: appeal.explanation,
            status: appeal.status,
            createdAt: appeal.created_at.toISOString(),
          },
        };
      });
    },
    async listForLab({ labId, actorId, after }) {
      return withTransaction(pool, async (client) => {
        const failure = await checkTaAccess(client, labId, actorId);
        if (failure) return { kind: failure };
        const { rows } = await client.query<
          AppealWithDecisionRow & { review_id: string | null }
        >(
          `SELECT ${appealColumns}, r.review_id
           ${appealWithDecision}
           LEFT JOIN leetkob.review_decisions r
             ON r.submission_id = a.submission_id AND r.constraint_id = a.constraint_id
           WHERE s.lab_id = $1 AND ($2::uuid IS NULL OR a.appeal_id > $2)
           ORDER BY a.appeal_id
           LIMIT $3`,
          [labId, after ?? null, pageSize + 1],
        );
        const items = rows.slice(0, pageSize).map((row) => ({
          ...view(row),
          reviewId: row.review_id,
        }));
        return {
          kind: "listed",
          items,
          nextCursor:
            rows.length > pageSize ? (items.at(-1)?.appealId ?? null) : null,
        };
      });
    },
    async listForStudent({ submissionId, actorId }) {
      return withTransaction(pool, async (client) => {
        const {
          rows: [submission],
        } = await client.query<{ class_id: string }>(
          `SELECT l.class_id
           FROM leetkob.submissions s
           JOIN leetkob.labs l USING (lab_id)
           WHERE s.submission_id = $1 AND s.student_id = $2`,
          [submissionId, actorId],
        );
        if (!submission) return { kind: "not-found" };
        if (
          !(await hasClassRole(client, submission.class_id, actorId, "student"))
        ) {
          return { kind: "forbidden" };
        }
        const { rows } = await client.query<AppealWithDecisionRow>(
          `SELECT ${appealColumns}
           ${appealWithDecision}
           WHERE s.submission_id = $1
           ORDER BY a.created_at, a.appeal_id`,
          [submissionId],
        );
        return { kind: "listed", items: rows.map(view) };
      });
    },
    decide(input) {
      return withTransaction(pool, (client) => saveDecision(client, input));
    },
  };
}
