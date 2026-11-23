import { loadRootEnv } from "./config/env.js";
import { createApp } from "./app.js";
import { createDemoDependencies } from "./fixtures/demo.js";
import { createDatabasePool } from "./db/pool.js";
import { createPostgresLabStore } from "./modules/labs/lab.repository.js";

loadRootEnv(true);

const portText = process.env.PORT ?? "3000";
if (!/^[0-9]+$/.test(portText) || Number(portText) > 65535) {
  throw new Error("PORT must be an integer between 0 and 65535.");
}
const demo = process.env.LAB_GRADER_DEMO === "1";
const pool = process.env.DATABASE_URL
  ? createDatabasePool(process.env.DATABASE_URL)
  : undefined;
pool?.on("error", () => console.error("Database connection error."));
const app = createApp({
  ...(demo
    ? createDemoDependencies()
    : { labs: [], reviews: [], authenticate: () => undefined }),
  labStore: pool ? createPostgresLabStore(pool) : undefined,
});
const server = app.listen(Number(portText), "127.0.0.1", (error) => {
  if (error) throw error;
  const address = server.address();
  if (address && typeof address !== "string") {
    console.log(
      `LeeTKOB backend listening on http://127.0.0.1:${address.port}`,
    );
    if (demo) console.log("Demo mode: synthetic data only.");
  }
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    server.close(() => {
      void pool?.end();
    });
  });
}
