import type { Pool, PoolClient } from "pg";
import { hashPassword } from "../auth/auth.password.js";
import {
  AdminUserError,
  type AdminUserItem,
  type AdminUserListQuery,
  type AdminUserPage,
  type AdminUserStore,
  type CreateAdminUserInput,
  type UserRole,
} from "./admin-user.types.js";

interface UserRow {
  user_id: string;
  email: string;
  user_code: string | null;
  full_name: string | null;
  role: UserRole;
  locked_at: Date | null;
  created_at: Date;
  class_count: number;
}

function toItem(row: UserRow): AdminUserItem {
  return {
    userId: row.user_id,
    email: row.email,
    userCode: row.user_code ?? null,
    fullName: row.full_name ?? null,
    role: row.role,
    isLocked: row.locked_at !== null,
    lockedAt: row.locked_at ? row.locked_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    classCount: row.class_count,
  };
}

async function assertAdminActor(client: Pool | PoolClient, actorId: string) {
  const { rows } = await client.query<{ role: string; locked_at: Date | null }>(
    "SELECT role, locked_at FROM leetkob.users WHERE user_id = $1",
    [actorId],
  );
  const actor = rows[0];
  if (!actor || actor.role !== "admin" || actor.locked_at !== null) {
    throw new AdminUserError("forbidden");
  }
}

export function createPostgresAdminUserStore(pool: Pool): AdminUserStore {
  return {
    async listUsers(
      actorId: string,
      query: AdminUserListQuery,
    ): Promise<AdminUserPage> {
      await assertAdminActor(pool, actorId);

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (query.search) {
        params.push(`%${query.search.toLowerCase()}%`);
        conditions.push(
          `(u.email LIKE $${params.length} OR lower(coalesce(u.user_code, '')) LIKE $${params.length} OR lower(coalesce(u.full_name, '')) LIKE $${params.length})`,
        );
      }
      if (query.role) {
        params.push(query.role);
        conditions.push(`u.role = $${params.length}`);
      }
      if (query.status === "locked") {
        conditions.push("u.locked_at IS NOT NULL");
      } else if (query.status === "active") {
        conditions.push("u.locked_at IS NULL");
      }

      const whereSql = conditions.length
        ? `WHERE ${conditions.join(" AND ")}`
        : "";

      const countRes = await pool.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM leetkob.users u ${whereSql}`,
        params,
      );
      const total = countRes.rows[0]?.total ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
      const offset = (query.page - 1) * query.pageSize;

      const listParams = [...params, query.pageSize, offset];
      const { rows } = await pool.query<UserRow>(
        `SELECT u.user_id, u.email, u.user_code, u.full_name, u.role, u.locked_at, u.created_at,
           (SELECT count(*)::int FROM leetkob.class_memberships m WHERE m.user_id = u.user_id) AS class_count
         FROM leetkob.users u
         ${whereSql}
         ORDER BY u.created_at DESC, u.user_id ASC
         LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
        listParams,
      );

      return {
        items: rows.map(toItem),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages,
          nextPage: query.page < totalPages ? query.page + 1 : null,
        },
      };
    },

    async createUser(
      actorId: string,
      input: CreateAdminUserInput,
    ): Promise<AdminUserItem> {
      const passwordHash = await hashPassword(input.password);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await assertAdminActor(client, actorId);

        const { rows } = await client.query<UserRow>(
          `INSERT INTO leetkob.users (email, password_hash, role, full_name, user_code)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING user_id, email, user_code, full_name, role, locked_at, created_at, 0::int AS class_count`,
          [
            input.email,
            passwordHash,
            input.role,
            input.fullName ?? null,
            input.userCode ?? null,
          ],
        );

        await client.query("COMMIT");
        return toItem(rows[0]!);
      } catch (error) {
        await client.query("ROLLBACK");
        const pgErr = error as { code?: string; constraint?: string };
        if (pgErr?.code === "23505") {
          const detail =
            pgErr.constraint === "users_user_code_key"
              ? "Mã người dùng (userCode) này đã tồn tại."
              : "Email này đã được sử dụng.";
          throw new AdminUserError("conflict", detail);
        }
        throw error;
      } finally {
        client.release();
      }
    },

    async createUser(
      actorId: string,
      input: CreateAdminUserInput,
    ): Promise<AdminUserItem> {
      const passwordHash = await hashPassword(input.password);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await assertAdminActor(client, actorId);

        const { rows } = await client.query<UserRow>(
          `INSERT INTO leetkob.users (email, password_hash, role, full_name, user_code)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING user_id, email, user_code, full_name, role, locked_at, created_at, 0::int AS class_count`,
          [
            input.email,
            passwordHash,
            input.role,
            input.fullName ?? null,
            input.userCode ?? null,
          ],
        );

        await client.query("COMMIT");
        return toItem(rows[0]!);
      } catch (error) {
        await client.query("ROLLBACK");
        const pgErr = error as { code?: string; constraint?: string };
        if (pgErr?.code === "23505") {
          const detail =
            pgErr.constraint === "users_user_code_key"
              ? "Mã người dùng (userCode) này đã tồn tại."
              : "Email này đã được sử dụng.";
          throw new AdminUserError("conflict", detail);
        }
        throw error;
      } finally {
        client.release();
      }
    },

    async setUserLocked(
      actorId: string,
      targetUserId: string,
      locked: boolean,
    ): Promise<AdminUserItem> {
      if (targetUserId === actorId) {
        throw new AdminUserError(
          "invalid-request",
          "Cannot lock or unlock your own administrator account.",
        );
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await assertAdminActor(client, actorId);

        const { rows } = await client.query<UserRow>(
          `UPDATE leetkob.users u
           SET locked_at = CASE WHEN $2::boolean THEN COALESCE(u.locked_at, now()) ELSE NULL END
           WHERE u.user_id = $1
           RETURNING u.user_id, u.email, u.user_code, u.full_name, u.role, u.locked_at, u.created_at,
             (SELECT count(*)::int FROM leetkob.class_memberships m WHERE m.user_id = u.user_id) AS class_count`,
          [targetUserId, locked],
        );

        const updated = rows[0];
        if (!updated) {
          throw new AdminUserError("not-found");
        }

        if (locked) {
          await client.query(
            "UPDATE leetkob.auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL",
            [targetUserId],
          );
        }

        await client.query("COMMIT");
        return toItem(updated);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
