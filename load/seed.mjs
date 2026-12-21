import { randomBytes, randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

function backend(path) {
  return import(pathToFileURL(resolve("apps/backend/src", path)).href);
}

const { loadRootEnv } = await backend("config/env.ts");
const { createDatabasePool, withTransaction } = await backend("db/pool.ts");
const { hashPassword } = await backend("modules/auth/auth.password.ts");

const [mode, fixturePath] = process.argv.slice(2);
if (!["create", "lock"].includes(mode) || !fixturePath) {
  throw new Error(
    "Run from the repository root with create|lock and a private fixture path.",
  );
}

loadRootEnv(true);
const pool = createDatabasePool(process.env.DATABASE_URL);

try {
  if (mode === "create") {
    const runId = randomBytes(8).toString("hex");
    const labId = `lab-pa5-load-${runId}`;
    const classId = `class-pa5-load-${runId}`;
    const taId = randomUUID();
    const password = randomBytes(30).toString("base64url");
    const passwordHash = await hashPassword(password);
    const accounts = Array.from({ length: 80 }, (_, index) => ({
      id: randomUUID(),
      email: `pa5-load-${runId}-${index + 1}@example.test`,
      password,
    }));

    await withTransaction(pool, async (client) => {
      await client.query(
        `INSERT INTO leetkob.users (user_id, email, password_hash, role, locked_at)
         VALUES ($1, $2, $3, 'ta', now())`,
        [taId, `pa5-load-ta-${runId}@example.test`, passwordHash],
      );
      await client.query(
        `INSERT INTO leetkob.users (user_id, email, password_hash, role)
         SELECT id, email, $3, 'student'
         FROM unnest($1::uuid[], $2::text[]) AS accounts(id, email)`,
        [
          accounts.map((account) => account.id),
          accounts.map((account) => account.email),
          passwordHash,
        ],
      );
      await client.query(
        `INSERT INTO leetkob.classes (class_id, name, created_by)
         VALUES ($1, 'PA5 synthetic load test', $2)`,
        [classId, taId],
      );
      await client.query(
        `INSERT INTO leetkob.class_memberships (class_id, user_id)
         SELECT $1, id FROM unnest($2::uuid[]) AS users(id)`,
        [classId, [taId, ...accounts.map((account) => account.id)]],
      );
      await client.query(
        `INSERT INTO leetkob.labs (lab_id, class_id, created_by, title, statement, opens_at, deadline)
         VALUES ($1, $2, $3, 'PA5 synthetic load test', 'Print 42.', now() - interval '1 minute', now() + interval '55 minutes')`,
        [labId, classId, taId],
      );
      await client.query(
        `INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output)
         VALUES ($1, 1, '', $2)`,
        [labId, "42\n"],
      );
      // A credential file never enters Git. A failed write rolls back the fixture.
      await writeFile(
        fixturePath,
        JSON.stringify({
          labId,
          accounts: accounts.map(({ email }) => ({ email, password })),
        }),
        { mode: 0o600, flag: "wx" },
      );
    });
    console.log(JSON.stringify({ labId, accounts: accounts.length }));
  } else {
    const { labId } = JSON.parse(await readFile(fixturePath, "utf8"));
    const runId = /^lab-pa5-load-([a-f0-9]{16})$/.exec(labId)?.[1];
    if (!runId) throw new Error("Fixture must be an isolated PA5 load lab.");

    await withTransaction(pool, async (client) => {
      const { rowCount } = await client.query(
        `UPDATE leetkob.users
         SET locked_at = COALESCE(locked_at, now())
         WHERE role = 'student'
           AND email ~ $1`,
        [`^pa5-load-${runId}-[0-9]+@example[.]test$`],
      );
      if (rowCount !== 80)
        throw new Error("Unexpected synthetic account count.");
      await client.query(
        `UPDATE leetkob.auth_sessions s
         SET revoked_at = COALESCE(s.revoked_at, now())
         FROM leetkob.users u
         WHERE s.user_id = u.user_id
           AND u.role = 'student'
           AND u.email ~ $1`,
        [`^pa5-load-${runId}-[0-9]+@example[.]test$`],
      );
    });
    console.log(JSON.stringify({ labId, accountsLocked: 80 }));
  }
} catch {
  console.error(
    `Synthetic fixture ${mode} failed. No connection details shown.`,
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
