// Test-only process owner. Never wire this fake judge into the application CLI.
import assert from "node:assert/strict";
import { createDatabasePool } from "../../src/db/pool.ts";
import { createPostgresWorkerQueue } from "../../src/worker/worker.repository.ts";
import { runWorker } from "../../src/worker/worker.service.ts";

process.once("message", async ({ connectionString, mode }) => {
  let pool;
  try {
    const url = new URL(connectionString);
    assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
    assert.match(url.pathname, /^\/leetkob_test_[a-f0-9]{24}$/);
    assert.ok(["hang", "finish"].includes(mode));
    pool = createDatabasePool(connectionString);
    const queue = createPostgresWorkerQueue(pool);
    const stop = new AbortController();
    for (const signal of ["SIGTERM", "SIGINT"])
      process.once(signal, () => stop.abort());
    process.on("message", (message) => {
      if (message.type === "stop") stop.abort();
    });
    await runWorker({
      queue: {
        ...queue,
        async complete(claim, result) {
          const saved = await queue.complete(claim, result);
          if (saved) process.send?.({ type: "completed" });
          stop.abort();
          return saved;
        },
      },
      judge: async (payload) => {
        process.send?.({ type: "judging", submissionId: payload.submissionId });
        if (mode === "hang") return new Promise(() => {});
        return {
          verdict: "AC",
          tests: payload.tests.map((test) => ({
            position: test.position,
            verdict: "AC",
          })),
        };
      },
      signal: stop.signal,
      pollMs: 20,
    });
  } catch {
    process.send?.({ type: "failure" });
    process.exitCode = 1;
  } finally {
    await pool?.end();
    process.disconnect?.();
  }
});
