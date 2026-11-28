import { randomBytes } from "node:crypto";
import { chmod, mkdir, open, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadRootEnv } from "../apps/backend/src/config/env.ts";
import { repositoryRoot } from "../apps/backend/src/config/paths.ts";
import { createDatabasePool } from "../apps/backend/src/db/pool.ts";
import {
  seedAccounts,
  seedTestAccounts,
} from "../apps/backend/src/modules/auth/auth.seed.ts";

loadRootEnv(true);
let pool;
try {
  const directory = new URL(".secrets/", repositoryRoot);
  const path = new URL("test-accounts.json", directory);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const generated = seedAccounts.map((account) => ({
    ...account,
    password: randomBytes(24).toString("base64url"),
  }));
  try {
    const file = await open(path, "wx", 0o600);
    try {
      await file.writeFile(
        JSON.stringify({ accounts: generated }, null, 2) + "\n",
        "utf8",
      );
    } finally {
      await file.close();
    }
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  await chmod(path, 0o600);
  const config = JSON.parse(await readFile(path, "utf8"));
  if (
    !Array.isArray(config.accounts) ||
    config.accounts.some(
      (entry) =>
        !entry ||
        typeof entry.email !== "string" ||
        typeof entry.password !== "string" ||
        entry.password.length < 20,
    )
  )
    throw new Error("Seed credential file is invalid.");
  pool = createDatabasePool(process.env.DATABASE_ADMIN_URL);
  const result = await seedTestAccounts(pool, config.accounts);
  console.log(
    `Seed ready: ${result.users} synthetic accounts and ${result.classes} classes.`,
  );
  console.log(
    `Credentials are in ignored ${fileURLToPath(path)}. Passwords were not printed.`,
  );
} catch {
  console.error(
    "Database seed failed. Check migrations and the existing ignored seed credentials; no accounts were reset.",
  );
  process.exitCode = 1;
} finally {
  if (pool) await pool.end();
}
