import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../db/pool.js";
import {
  CatalogError,
  type CatalogActor,
  type CatalogStore,
  type ClassSummary,
  type LabSummary,
  type LabDetail,
  type LabFilters,
} from "./catalog.types.js";

// The existing membership, class, creator and constraint indexes cover these reads.
function snapshot<T>(
  pool: Pool,
  actor: CatalogActor,
  read: (db: PoolClient) => Promise<T>,
) {
  return withTransaction(pool, async (db) => {
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const user = await db.query<{ role: string }>(
      `SELECT role
       FROM leetkob.users
       WHERE user_id = $1`,
      [actor.userId],
    );
    if (user.rows[0]?.role !== actor.role) throw new CatalogError("forbidden");
    return read(db);
  });
}

function page<T>(rows: T[], key: (row: T) => string) {
  const items = rows.slice(0, 50);
  return { items, nextCursor: rows.length > 50 ? key(items[49]) : null };
}

async function classes(
  db: PoolClient,
  actor: CatalogActor,
  id?: string,
  after = "",
) {
  const result = await db.query<ClassSummary>(
    `SELECT
       c.class_id AS "classId",
       c.name,
       (
         SELECT count(*)::int
         FROM leetkob.class_memberships cm
           JOIN leetkob.users u USING (user_id)
         WHERE cm.class_id = c.class_id
           AND u.role = 'student'
       ) AS "studentCount",
       (
         SELECT count(*)::int
         FROM leetkob.class_memberships cm
           JOIN leetkob.users u USING (user_id)
         WHERE cm.class_id = c.class_id
           AND u.role = 'ta'
       ) AS "taCount",
       (
         SELECT count(*)::int
         FROM leetkob.labs l
         WHERE l.class_id = c.class_id
           AND (
             $4 = 'ta'
             OR l.opens_at <= $5
           )
       ) AS "labCount"
     FROM leetkob.classes c
       JOIN leetkob.class_memberships m USING (class_id)
     WHERE m.user_id = $1
       AND (
         $2::text IS NULL
         OR c.class_id = $2
       )
       AND c.class_id COLLATE "C" > $3
     ORDER BY
       c.class_id COLLATE "C"
     LIMIT 51`,
    [actor.userId, id ?? null, after, actor.role, actor.now],
  );
  return result.rows;
}

async function assertClass(db: PoolClient, actor: CatalogActor, id: string) {
  const result = await db.query(
    `SELECT 1
     FROM leetkob.class_memberships
     WHERE class_id = $1
       AND user_id = $2`,
    [id, actor.userId],
  );
  if (!result.rowCount) throw new CatalogError("not-found");
}

interface LabRow {
  lab_id: string;
  class_id: string;
  class_name: string;
  title: string;
  opens_at: Date;
  deadline: Date;
  max_score_units: number;
  created_by: string;
  creator_code: string | null;
  creator_name: string | null;
  published_at: Date | null;
  created_by_me: boolean;
  statement?: string;
  test_count?: number;
  cpu_time_seconds?: number;
  memory_limit_mb?: number;
  constraints?: LabDetail["constraints"];
}

function summary(row: LabRow, actor: CatalogActor): LabSummary {
  return {
    labId: row.lab_id,
    classId: row.class_id,
    className: row.class_name,
    title: row.title,
    opensAt: row.opens_at.toISOString(),
    deadline: row.deadline.toISOString(),
    maxScore: row.max_score_units / 100,
    createdBy: row.created_by,
    creatorCode: row.creator_code,
    creatorName: row.creator_name,
    publishedAt: row.published_at ? row.published_at.toISOString() : null,
    createdByMe: actor.role === "ta" && row.created_by_me,
    availability:
      actor.now < row.opens_at
        ? "upcoming"
        : actor.now >= row.deadline
          ? "closed"
          : "open",
  };
}

async function labs(
  db: PoolClient,
  actor: CatalogActor,
  filters: LabFilters,
  id?: string,
) {
  if (filters.classId) await assertClass(db, actor, filters.classId);

  const detailColumns = id
    ? `,
       l.statement,
       l.cpu_time_seconds,
       l.memory_limit_mb,
       (
         SELECT count(*)::int
         FROM leetkob.test_cases t
         WHERE t.lab_id = l.lab_id
       ) AS test_count,
       (
         SELECT COALESCE(
           jsonb_agg(
             jsonb_build_object(
               'constraintId', v.constraint_id,
               'text', v.text,
               'deduction', v.deduction_units / 100.0
             )
             ORDER BY v.position
           ),
           '[]'::jsonb
         )
         FROM leetkob.constraints v
         WHERE v.lab_id = l.lab_id
       ) AS constraints`
    : "";

  return (
    await db.query<LabRow>(
      `SELECT
         l.lab_id,
         l.class_id,
         c.name AS class_name,
         l.title,
         l.opens_at,
         l.deadline,
         l.max_score_units,
         l.created_by,
         creator.user_code AS creator_code,
         creator.full_name AS creator_name,
         l.published_at,
         l.created_by = $1 AS created_by_me${detailColumns}
       FROM leetkob.labs l
       JOIN leetkob.classes c USING (class_id)
       LEFT JOIN leetkob.users creator
         ON creator.user_id = l.created_by
       JOIN leetkob.class_memberships m
         ON m.class_id = l.class_id
         AND m.user_id = $1
       WHERE ($2::text IS NULL OR l.class_id = $2)
         AND ($3::text IS NULL OR l.lab_id = $3)
         AND ($4 = 'ta' OR l.opens_at <= $5)
         AND (NOT $6::boolean OR l.created_by = $1)
         AND l.lab_id COLLATE "C" > $7
       ORDER BY l.lab_id COLLATE "C"
       LIMIT 51`,
      [
        actor.userId,
        filters.classId ?? null,
        id ?? null,
        actor.role,
        actor.now,
        filters.mine ?? false,
        filters.after ?? "",
      ],
    )
  ).rows;
}

export function createPostgresCatalogStore(pool: Pool): CatalogStore {
  return {
    listClasses: (actor, after) =>
      snapshot(pool, actor, async (db) =>
        page(await classes(db, actor, undefined, after), (c) => c.classId),
      ),
    getClass: (actor, id) =>
      snapshot(pool, actor, async (db) => {
        const row = (await classes(db, actor, id))[0];
        if (!row) throw new CatalogError("not-found");
        return row;
      }),
    listLabs: (actor, filters) =>
      snapshot(pool, actor, async (db) =>
        page(
          (await labs(db, actor, filters)).map((l) => summary(l, actor)),
          (l) => l.labId,
        ),
      ),
    getLab: (actor, id) =>
      snapshot(pool, actor, async (db) => {
        const row = (await labs(db, actor, {}, id))[0];
        if (!row) throw new CatalogError("not-found");
        return {
          ...summary(row, actor),
          statement: row.statement!,
          constraints: row.constraints!,
          testCount: row.test_count!,
          limits: {
            cpuTimeSeconds: row.cpu_time_seconds!,
            memoryLimitMb: row.memory_limit_mb!,
          },
        };
      }),
  };
}
