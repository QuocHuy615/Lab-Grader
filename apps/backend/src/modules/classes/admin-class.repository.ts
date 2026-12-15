import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import {
  AdminClassError,
  type AdminClassStore,
  type AdminClassSummary,
} from "./admin-class.types.js";

async function authorize(
  db: PoolClient,
  actorId: string,
  classId?: string,
  lock = false,
) {
  // Class -> actor -> target lock order matches existing class operations.
  if (classId !== undefined) {
    const classroom = await db.query(
      `SELECT class_id
       FROM leetkob.classes
       WHERE class_id = $1
       ${lock ? "FOR KEY SHARE" : ""}`,
      [classId],
    );
    if (!classroom.rowCount) throw new AdminClassError("not-found");
  }

  const actor = await db.query<{ role: string }>(
    `SELECT role
     FROM leetkob.users
     WHERE user_id = $1
     ${lock ? "FOR SHARE" : ""}`,
    [actorId],
  );
  if (actor.rows[0]?.role !== "admin") throw new AdminClassError("forbidden");
}

function page<T>(rows: T[], key: (item: T) => string) {
  const items = rows.slice(0, 50);
  return { items, nextCursor: rows.length > 50 ? key(items[49]!) : null };
}

export function createPostgresAdminClassStore(pool: Pool): AdminClassStore {
  const read = <T>(
    actorId: string,
    classId: string | undefined,
    operation: (db: PoolClient) => Promise<T>,
  ) =>
    withTransaction(pool, async (db) => {
      await db.query(
        "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
      );
      await authorize(db, actorId, classId);
      return operation(db);
    });
  return {
    getClass: (actorId, classId) =>
      read(actorId, classId, async (db) => {
        const result = await db.query<AdminClassSummary>(
          `SELECT
             c.class_id AS "classId",
             c.name,
             (
               SELECT count(*)::int
               FROM leetkob.class_memberships m
                 JOIN leetkob.users u USING (user_id)
               WHERE m.class_id = c.class_id
                 AND u.role = 'ta'
             ) AS "taCount"
           FROM leetkob.classes c
           WHERE c.class_id = $1`,
          [classId],
        );
        return result.rows[0]!;
      }),
    assertCanManage: (actorId, classId) =>
      read(actorId, classId, async () => {}),
    listClasses: (actorId, after) =>
      read(actorId, undefined, async (db) => {
        const result = await db.query<AdminClassSummary>(
          `SELECT
             c.class_id AS "classId",
             c.name,
             (
               SELECT count(*)::int
               FROM leetkob.class_memberships m
                 JOIN leetkob.users u USING (user_id)
               WHERE m.class_id = c.class_id
                 AND u.role = 'ta'
             ) AS "taCount"
           FROM leetkob.classes c
           WHERE c.class_id COLLATE "C" > $1
           ORDER BY
             c.class_id COLLATE "C"
           LIMIT 51`,
          [after ?? ""],
        );
        return page(result.rows, (c) => c.classId);
      }),
    createClass: (actorId, input) =>
      withTransaction(pool, async (db) => {
        await authorize(db, actorId, undefined, true);
        try {
          const result = await db.query<{ classId: string; name: string }>(
            `INSERT INTO leetkob.classes (class_id, name, created_by)
             VALUES ($1, $2, $3)
             RETURNING class_id AS "classId", name`,
            [input.classId, input.name, actorId],
          );
          const created = result.rows[0]!;
          return {
            classId: created.classId,
            name: created.name,
            taCount: 0,
          };
        } catch (error) {
          const pgErr = error as { code?: string };
          if (pgErr?.code === "23505") {
            throw new AdminClassError("conflict");
          }
          throw error;
        }
      }),
    listTas: (actorId, classId, after) =>
      read(actorId, classId, async (db) => {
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
             AND u.role = 'ta'
             AND u.email COLLATE "C" > $2
           ORDER BY
             u.email COLLATE "C"
           LIMIT 51`,
          [classId, after ?? ""],
        );
        return page(
          result.rows.map((row) => ({
            userId: row.user_id,
            email: row.email,
            userCode: row.user_code,
            fullName: row.full_name,
            assignedAt: row.created_at.toISOString(),
          })),
          (ta) => ta.email,
        );
      }),
    assignTa: (actorId, classId, email) =>
      withTransaction(pool, async (db) => {
        await authorize(db, actorId, classId, true);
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
        const ta = target.rows[0];
        if (!ta || ta.role !== "ta") throw new AdminClassError("not-found");
        const inserted = await db.query<{ created_at: Date }>(
          `INSERT INTO leetkob.class_memberships (class_id, user_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING
           RETURNING created_at`,
          [classId, ta.user_id],
        );
        const row =
          inserted.rows[0] ??
          (
            await db.query<{ created_at: Date }>(
              `SELECT created_at
               FROM leetkob.class_memberships
               WHERE class_id = $1
                 AND user_id = $2
               FOR SHARE`,
              [classId, ta.user_id],
            )
          ).rows[0];
        if (!row) throw new Error("Assignment changed during transaction.");
        return {
          classId,
          ta: {
            userId: ta.user_id,
            email: ta.email,
            userCode: ta.user_code,
            fullName: ta.full_name,
            assignedAt: row.created_at.toISOString(),
          },
          added: inserted.rowCount === 1,
        };
      }),
  };
}
