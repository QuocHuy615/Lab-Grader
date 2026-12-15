import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import type {
  AppealFailureKind,
  AppealStore,
  CreateAppealInput,
} from "./appeal.types.js";

const appealWindowMs = 7 * 24 * 60 * 60 * 1000;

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
  };
}
