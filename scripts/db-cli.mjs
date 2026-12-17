import { loadRootEnv } from "../apps/backend/src/config/env.ts";
import { createDatabasePool } from "../apps/backend/src/db/pool.ts";
import { migrate } from "../apps/backend/src/db/migrate.ts";

loadRootEnv(true);

const command = process.argv[2];
let pool;
try {
  if (!["migrate", "check"].includes(command))
    throw new Error("Unknown database command.");
  pool = createDatabasePool(
    command === "migrate"
      ? process.env.DATABASE_ADMIN_URL
      : process.env.DATABASE_URL,
  );
  if (command === "migrate") {
    const applied = await migrate(pool);
    console.log(
      applied.length
        ? `Applied migrations: ${applied.join(", ")}`
        : "Database migrations already up to date.",
    );
  } else {
    await pool.query(`SELECT 1
     FROM leetkob.labs
     LIMIT 1`);
    console.log("Database connected; lab schema is accessible.");
  }
} catch {
  // Connection errors can contain hostnames/usernames; do not dump configuration.
  console.error(
    "Database command failed. Check configuration, database health and migration history. No credentials displayed.",
  );
  process.exitCode = 1;
} finally {
  if (pool) await pool.end();
}
