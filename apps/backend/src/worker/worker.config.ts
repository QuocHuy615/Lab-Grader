import { createHash } from "node:crypto";

export function databaseSandboxScope(connectionString: string) {
  const url = new URL(connectionString);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    url.pathname === "/"
  )
    throw new Error("Invalid worker database configuration.");
  return createHash("sha256")
    .update(JSON.stringify([url.hostname, url.port || "5432", url.pathname]))
    .digest("hex");
}

export function workerConfig(env: NodeJS.ProcessEnv, args: readonly string[]) {
  if (!env.DATABASE_URL) throw new Error("Worker database is not configured.");
  if (args.length > 1 || (args.length === 1 && args[0] !== "--once"))
    throw new Error("Use worker with optional --once.");
  const image = env.JUDGE_IMAGE ?? "leetkob-judge:cpp17";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_./:@-]{0,254}$/.test(image))
    throw new Error("Invalid worker image reference.");
  return {
    connectionString: env.DATABASE_URL,
    scope: databaseSandboxScope(env.DATABASE_URL),
    image,
    once: args[0] === "--once",
  };
}
