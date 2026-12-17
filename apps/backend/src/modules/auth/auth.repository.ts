import type { Pool } from "pg";
import type { AuthStore, SessionUser } from "./auth.types.js";

export function createPostgresAuthStore(pool: Pool): AuthStore {
  return {
    async findUser(email) {
      const { rows } = await pool.query<{
        user_id: string;
        email: string;
        password_hash: string;
        locked_at: Date | null;
      }>(
        `SELECT
           user_id,
           email,
           password_hash,
           locked_at
         FROM leetkob.users
         WHERE email = $1`,
        [email],
      );
      const user = rows[0];
      return user
        ? {
            userId: user.user_id,
            email: user.email,
            passwordHash: user.password_hash,
            lockedAt: user.locked_at,
          }
        : undefined;
    },

    async saveSession(userId, passwordHash, tokenHash, createdAt, expiresAt) {
      // A password changed after verification cannot mint a session from its old hash.
      const result = await pool.query(
        `INSERT INTO leetkob.auth_sessions (token_hash, user_id, created_at, expires_at)
         SELECT $1, user_id, $3, $4
         FROM leetkob.users
         WHERE user_id = $2
           AND password_hash = $5`,
        [tokenHash, userId, createdAt, expiresAt, passwordHash],
      );
      return result.rowCount === 1;
    },

    async resolveSession(tokenHash, now) {
      const { rows } = await pool.query<{
        user_id: string;
        email: string;
        user_code: string | null;
        full_name: string | null;
        role: SessionUser["role"];
        class_ids: string[];
      }>(
        `SELECT
           u.user_id,
           u.email,
           u.user_code,
           u.full_name,
           u.role,
           ARRAY(
             SELECT m.class_id
             FROM leetkob.class_memberships m
             WHERE m.user_id = u.user_id
             ORDER BY m.class_id
           ) AS class_ids
         FROM leetkob.auth_sessions s
         JOIN leetkob.users u USING (user_id)
         WHERE s.token_hash = $1
           AND s.revoked_at IS NULL
           AND s.expires_at > $2
           AND u.locked_at IS NULL`,
        [tokenHash, now],
      );
      const user = rows[0];
      return user
        ? {
            userId: user.user_id,
            email: user.email,
            userCode: user.user_code,
            fullName: user.full_name,
            role: user.role,
            classIds: user.class_ids,
          }
        : undefined;
    },

    async revokeSession(tokenHash, now) {
      await pool.query(
        `UPDATE leetkob.auth_sessions
         SET
           revoked_at = $2
         WHERE token_hash = $1
           AND revoked_at IS NULL`,
        [tokenHash, now],
      );
    },

    async updatePasswordHash(userId, expectedOldHash, newHash) {
      await pool.query(
        `UPDATE leetkob.users
         SET
           password_hash = $3
         WHERE user_id = $1
           AND password_hash = $2`,
        [userId, expectedOldHash, newHash],
      );
    },
  };
}
