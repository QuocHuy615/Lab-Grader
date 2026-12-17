import type { Pool } from "pg";
import { withTransaction } from "../../db/pool.js";
import {
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from "./auth.password.js";

export const seedAccounts = [
  {
    email: "admin@leetkob.test",
    role: "admin",
    userCode: "AD001",
    fullName: "Admin leetkob",
  },
  {
    email: "ta1@leetkob.test",
    role: "ta",
    userCode: "GV001",
    fullName: "Trần Hoàng Nam",
  },
  {
    email: "ta2@leetkob.test",
    role: "ta",
    userCode: "GV002",
    fullName: "Lê Thị Thu Hà",
  },
  {
    email: "student1@leetkob.test",
    role: "student",
    userCode: "23120001",
    fullName: "Phạm Gia Huy",
  },
  {
    email: "student2@leetkob.test",
    role: "student",
    userCode: "23120002",
    fullName: "Võ Ngọc Khánh Linh",
  },
] as const;

const legacySeedNames = new Set([
  "Quản trị viên hệ thống",
  "Giảng viên 1",
  "Giảng viên 2",
  "Sinh viên 1",
  "Sinh viên 2",
]);

export interface SeedCredential {
  email: string;
  password: string;
}

const seedClasses = [
  ["class-pa3-a", "PA3 - Class A"],
  ["class-pa3-b", "PA3 - Class B"],
  ["class-pa3-c", "PA3 - Class C"],
] as const;

export async function seedTestAccounts(
  pool: Pool,
  credentials: readonly SeedCredential[],
) {
  if (
    credentials.length !== seedAccounts.length ||
    new Set(credentials.map((entry) => entry.email)).size !==
      seedAccounts.length ||
    seedAccounts.some(
      (account) =>
        !credentials.some(
          (entry) =>
            entry.email === account.email && entry.password.length >= 20,
        ),
    )
  )
    throw new Error(
      "Seed credentials do not match the expected synthetic accounts.",
    );
  // Compute hashes outside the transaction; no plaintext is stored in PostgreSQL.
  const hashes = await Promise.all(
    credentials.map(async (entry) => ({
      ...entry,
      hash: await hashPassword(entry.password),
    })),
  );
  return withTransaction(pool, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(735131141)");
    const users = new Map<string, string>();
    for (const account of seedAccounts) {
      const secret = hashes.find((entry) => entry.email === account.email)!;
      const { rows } = await client.query<{
        user_id: string;
        role: string;
        password_hash: string;
        user_code: string | null;
        full_name: string | null;
      }>(
        `SELECT
           user_id,
           role,
           password_hash,
           user_code,
           full_name
         FROM leetkob.users
         WHERE email = $1
         FOR UPDATE`,
        [account.email],
      );
      if (rows[0]) {
        if (
          rows[0].role !== account.role ||
          !(await verifyPassword(secret.password, rows[0].password_hash))
        )
          throw new Error(
            "Existing seed identity differs; no account was reset.",
          );
        if (needsPasswordRehash(rows[0].password_hash)) {
          await client.query(
            "UPDATE leetkob.users SET password_hash = $2 WHERE user_id = $1",
            [rows[0].user_id, secret.hash],
          );
        }
        if (
          !rows[0].user_code ||
          !rows[0].full_name ||
          legacySeedNames.has(rows[0].full_name)
        ) {
          await client.query(
            `UPDATE leetkob.users
             SET
               user_code = COALESCE(user_code, $2),
               full_name = $3
             WHERE user_id = $1`,
            [rows[0].user_id, account.userCode, account.fullName],
          );
        }
        users.set(account.email, rows[0].user_id);
      } else {
        const inserted = await client.query<{ user_id: string }>(
          `INSERT INTO leetkob.users (email, password_hash, role, user_code, full_name)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING user_id`,
          [
            account.email,
            secret.hash,
            account.role,
            account.userCode,
            account.fullName,
          ],
        );
        users.set(account.email, inserted.rows[0].user_id);
      }
    }
    const admin = users.get("admin@leetkob.test")!;
    for (const [id, name] of seedClasses) {
      await client.query(
        `INSERT INTO leetkob.classes (class_id, name, created_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (class_id) DO NOTHING`,
        [id, name, admin],
      );
      const current = await client.query(
        `SELECT created_by
         FROM leetkob.classes
         WHERE class_id = $1`,
        [id],
      );
      if (current.rows[0].created_by !== admin)
        throw new Error("Existing seed class has another owner.");
    }
    for (const [email, classId] of [
      ["ta1@leetkob.test", "class-pa3-a"],
      ["ta1@leetkob.test", "class-pa3-c"],
      ["ta2@leetkob.test", "class-pa3-b"],
      ["student1@leetkob.test", "class-pa3-a"],
      ["student2@leetkob.test", "class-pa3-a"],
    ])
      await client.query(
        `INSERT INTO leetkob.class_memberships (class_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [classId, users.get(email)],
      );
    return { users: users.size, classes: seedClasses.length };
  });
}
