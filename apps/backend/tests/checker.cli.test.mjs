import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const run = promisify(execFile);
const cli = fileURLToPath(
  new URL("../src/checker/dataset.cli.ts", import.meta.url),
);
test("CLI help needs neither Docker, a database nor model credentials", async () => {
  const result = await run(
    process.execPath,
    ["--import", "tsx", cli, "--help"],
    {
      env: {
        ...process.env,
        MODEL_OFF: "invalid",
        GEMINI_API_KEY: "not-a-key",
        DATABASE_URL: "not-a-database",
      },
    },
  );
  assert.match(result.stdout, /--data.*--predictions/);
  assert.equal(result.stderr, "");
});
test("CLI failure is nonzero, sanitized and opens no provider connection", async () => {
  const sentinel = "private-config-sentinel";
  await assert.rejects(
    run(
      process.execPath,
      ["--import", "tsx", cli, "--data", "missing", "--predictions", "missing"],
      {
        env: { ...process.env, MODEL_OFF: "invalid", GEMINI_API_KEY: sentinel },
      },
    ),
    (error) => {
      assert.equal(error.code, 2);
      assert.match(error.stderr, /Checker failed/);
      assert(!error.stdout.includes(sentinel));
      assert(!error.stderr.includes(sentinel));
      return true;
    },
  );
});
