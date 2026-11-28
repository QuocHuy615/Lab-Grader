import { randomBytes } from "node:crypto";
import { access, chmod, mkdir, open, readFile } from "node:fs/promises";
import { resolve } from "node:path";

// Run from the repository root. Existing secrets/config are never overwritten.
async function writeOnce(path, contents) {
  const handle = await open(path, "wx", 0o600);
  try {
    await handle.writeFile(contents, "utf8");
  } finally {
    await handle.close();
  }
}

async function secret(name, allowCreate) {
  const path = resolve(".secrets", name);
  if (allowCreate) {
    try {
      await writeOnce(path, randomBytes(32).toString("hex") + "\n");
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  const value = (await readFile(path, "utf8")).trim();
  if (!/^[a-f0-9]{64}$/.test(value))
    throw new Error("Existing database secret has an unexpected format.");
  // Compose mounts individual files with host permissions. PostgreSQL runs as
  // another UID on Linux and must read them; the host directory stays 0700.
  await chmod(path, 0o444);
  return value;
}

try {
  const port = process.env.POSTGRES_PORT ?? "5432";
  if (!/^[1-9][0-9]*$/.test(port) || Number(port) > 65535)
    throw new Error("POSTGRES_PORT must be an integer from 1 to 65535.");
  await mkdir(".secrets", { recursive: true, mode: 0o700 });
  await chmod(".secrets", 0o700);
  let configExists = true;
  try {
    await access(".env.database");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    configExists = false;
  }
  // Missing secrets beside existing config must not silently become new passwords.
  const ownerPassword = await secret("postgres_password", !configExists);
  const appPassword = await secret("app_password", !configExists);
  const config = [
    "# Generated locally. Contains credentials; never commit or share.",
    `POSTGRES_PORT=${port}`,
    `DATABASE_URL=postgresql://leetkob_app:${appPassword}@127.0.0.1:${port}/leetkob`,
    `DATABASE_ADMIN_URL=postgresql://leetkob_owner:${ownerPassword}@127.0.0.1:${port}/leetkob`,
    "",
  ].join("\n");
  try {
    await writeOnce(".env.database", config);
    console.log("Database configuration created; no secret values displayed.");
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.log("Existing .env.database kept; no credentials overwritten.");
  }
} catch {
  console.error(
    "Database configuration failed. Check file permissions and POSTGRES_PORT; existing files were kept.",
  );
  process.exitCode = 1;
}
