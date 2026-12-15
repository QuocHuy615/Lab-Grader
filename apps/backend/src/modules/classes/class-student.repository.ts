import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import {
  ClassStudentError,
  type ClassStudentStore,
} from "./class-student.types.js";

async function authorize(
  db: PoolClient,
  classId: string,
  actorId: string,
  lock: boolean,
) {
  // Same class -> actor -> membership lock order as lab creation. Role and
  // membership cannot be revoked while an authorized enrollment is committing.
  const classroom = await db.query(
    `SELECT class_id
     FROM leetkob.classes
     WHERE class_id = $1
     ${lock ? "FOR KEY SHARE" : ""}`,
    [classId],
  );
  if (!classroom.rowCount) throw new ClassStudentError("class-not-found");

  const actor = await db.query<{ role: string }>(
    `SELECT role
     FROM leetkob.users
     WHERE user_id = $1
     ${lock ? "FOR SHARE" : ""}`,
    [actorId],
  );
  if (actor.rows[0]?.role !== "ta") throw new ClassStudentError("forbidden");

  const membership = await db.query(
    `SELECT user_id
     FROM leetkob.class_memberships
     WHERE class_id = $1
       AND user_id = $2
     ${lock ? "FOR SHARE" : ""}`,
    [classId, actorId],
  );
  if (!membership.rowCount) throw new ClassStudentError("forbidden");
}

export function createPostgresClassStudentStore(pool: Pool): ClassStudentStore {
  return {
    assertCanManage: (classId, actorId) =>
      withTransaction(pool, async (db) => {
        await db.query(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
        );
        await authorize(db, classId, actorId, false);
      }),
    list: (classId, actorId, after) =>
      withTransaction(pool, async (db) => {
        await db.query(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
        );
        await authorize(db, classId, actorId, false);
        const result = await db.query<{
          user_id: string;
          email: string;
          user_code: string | null;
          full_name: string | null;
          created_at: Date;
        }>(
          `SELECT
             u.user_id,
             u.email,
             u.user_code,
             u.full_name,
             m.created_at
           FROM leetkob.class_memberships m
             JOIN leetkob.users u USING (user_id)
           WHERE m.class_id = $1
             AND u.role = 'student'
             AND u.email COLLATE "C" > $2
           ORDER BY
             u.email COLLATE "C"
           LIMIT 51`,
          [classId, after ?? ""],
        );
        const items = result.rows.slice(0, 50).map((row) => ({
          userId: row.user_id,
          email: row.email,
          userCode: row.user_code,
          fullName: row.full_name,
          joinedAt: row.created_at.toISOString(),
        }));
        return {
          items,
          nextCursor: result.rows.length > 50 ? items[49].email : null,
        };
      }),
    add: (classId, actorId, email) =>
      withTransaction(pool, async (db) => {
        await authorize(db, classId, actorId, true);
        const target = await db.query<{
          user_id: string;
          email: string;
          user_code: string | null;
          full_name: string | null;
          role: string;
        }>(
          `SELECT
             user_id,
             email,
             user_code,
             full_name,
             role
           FROM leetkob.users
           WHERE email = $1
           FOR SHARE`,
          [email],
        );
        const user = target.rows[0];
        if (!user || user.role !== "student")
          throw new ClassStudentError("student-not-found");
        const inserted = await db.query<{ created_at: Date }>(
          `INSERT INTO leetkob.class_memberships (class_id, user_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING
           RETURNING created_at`,
          [classId, user.user_id],
        );
        const membership =
          inserted.rows[0] ??
          (
            await db.query<{ created_at: Date }>(
              `SELECT created_at
               FROM leetkob.class_memberships
               WHERE class_id = $1
                 AND user_id = $2
               FOR SHARE`,
              [classId, user.user_id],
            )
          ).rows[0];
        if (!membership)
          throw new Error("Membership changed during enrollment.");
        return {
          classId,
          student: {
            userId: user.user_id,
            email: user.email,
            userCode: user.user_code,
            fullName: user.full_name,
            joinedAt: membership.created_at.toISOString(),
          },
          added: inserted.rowCount === 1,
        };
      }),
  };
}
