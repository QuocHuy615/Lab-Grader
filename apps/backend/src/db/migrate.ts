import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import type pg from "pg";
import { repositoryRoot } from "../config/paths.js";

const migrationLock = 735_131_140;

export async function migrate(
  pool: pg.Pool,
  directory: URL = new URL("db/migrations/", repositoryRoot),
) {
  const filenames = (await readdir(directory))
    .filter((name) => /^[0-9]{3}_[a-z0-9_]+\.sql$/.test(name))
    .sort();
  if (filenames.length === 0) throw new Error("No database migrations found.");
  const migrations = await Promise.all(
    filenames.map(async (name) => {
      const sql = (await readFile(new URL(name, directory), "utf8")).replace(
        /\r\n/g,
        "\n",
      );
      return {
        name,
        sql,
        checksum: createHash("sha256").update(sql).digest("hex"),
      };
    }),
  );
  const client = await pool.connect();
  let locked = false;
  let discard = false;
  const applied: string[] = [];
  try {
    // Serialize runners on one session; migrations and history share a transaction.
    await client.query("SELECT pg_advisory_lock($1)", [migrationLock]);
    locked = true;
    await client.query(`CREATE TABLE IF NOT EXISTS public.schema_migrations (
      name text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const history = await client.query<{ name: string; checksum: string }>(
      `SELECT
         name,
         checksum
       FROM public.schema_migrations
       ORDER BY
         name`,
    );
    for (const row of history.rows) {
      const file = migrations.find((migration) => migration.name === row.name);
      if (!file || file.checksum !== row.checksum)
        throw new Error("Applied migration differs from repository history.");
    }
    const existing = new Set(history.rows.map((row) => row.name));
    for (const migration of migrations) {
      if (existing.has(migration.name)) continue;
      if (history.rows.some((row) => row.name > migration.name))
        throw new Error("New migrations must follow applied migrations.");
      await client.query("BEGIN");
      try {
        await client.query(migration.sql);
        await client.query(
          "INSERT INTO public.schema_migrations (name, checksum) VALUES ($1, $2)",
          [migration.name, migration.checksum],
        );
        await client.query("COMMIT");
        applied.push(migration.name);
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {
          discard = true;
        });
        throw error;
      }
    }
    return applied;
  } finally {
    if (locked && !discard)
      await client
        .query("SELECT pg_advisory_unlock($1)", [migrationLock])
        .catch(() => {
          discard = true;
        });
    client.release(discard);
  }
}
