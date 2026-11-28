import assert from "node:assert/strict";
import { test } from "node:test";
import {
  databaseSandboxScope,
  workerConfig,
} from "../src/worker/worker.config.ts";
test("sandbox scope is stable across database credential rotation and differs between databases", () => {
  const a = databaseSandboxScope(
    "postgresql://owner:first@localhost:5432/leetkob",
  );
  assert.match(a, /^[a-f0-9]{64}$/);
  assert.equal(
    a,
    databaseSandboxScope("postgresql://app:second@localhost/leetkob"),
  );
  assert.notEqual(
    a,
    databaseSandboxScope("postgresql://app:second@localhost/other"),
  );
});
test("worker requires database configuration, permits --once and validates the image", () => {
  assert.throws(() => workerConfig({}, []));
  const env = { DATABASE_URL: "postgresql://localhost/leetkob" };
  assert.equal(workerConfig(env, ["--once"]).once, true);
  assert.equal(workerConfig(env, []).image, "leetkob-judge:cpp17");
  assert.throws(() => workerConfig(env, ["--unsafe"]));
  assert.throws(() =>
    workerConfig({ ...env, JUDGE_IMAGE: "--privileged" }, []),
  );
  assert.throws(() => databaseSandboxScope("https://example.test/db"));
});
