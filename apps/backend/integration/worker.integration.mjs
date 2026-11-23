import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { before, beforeEach, after, test } from "node:test";
import { createDatabasePool } from "../src/db/pool.ts";
import { migrate } from "../src/db/migrate.ts";
import { loadRootEnv } from "../src/config/env.ts";
import { createPostgresSubmissionStore } from "../src/modules/submissions/submission.repository.ts";
import { createPostgresWorkerQueue } from "../src/worker/worker.repository.ts";

loadRootEnv(true);
const databaseName = `leetkob_test_${randomBytes(12).toString("hex")}`;
let owner, admin, app, queue, appConnection, studentId, labId;
let created = false;
function localUrl(value) {
  assert.ok(value, "Worker integration tests require db:init and db:up.");
  const url = new URL(value);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol));
  return url;
}
before(async () => {
  const ownerUrl = localUrl(
    process.env.DATABASE_TEST_ADMIN_URL ?? process.env.DATABASE_ADMIN_URL,
  );
  const appUrl = localUrl(
    process.env.DATABASE_TEST_URL ?? process.env.DATABASE_URL,
  );
  assert.equal(ownerUrl.host, appUrl.host);
  assert.match(databaseName, /^leetkob_test_[a-f0-9]{24}$/);
  owner = createDatabasePool(ownerUrl.toString());
  await owner.query(`CREATE DATABASE "${databaseName}"`);
  created = true;
  ownerUrl.pathname = appUrl.pathname = `/${databaseName}`;
  admin = createDatabasePool(ownerUrl.toString());
  appConnection = appUrl.toString();
  app = createDatabasePool(appConnection);
  queue = createPostgresWorkerQueue(app);
  await migrate(admin);
  const taId = randomUUID();
  studentId = randomUUID();
  for (const [userId, role] of [
    [taId, "ta"],
    [studentId, "student"],
  ])
    await app.query(
      "INSERT INTO leetkob.users (user_id,email,password_hash,role) VALUES ($1,$2,$3,$4)",
      [
        userId,
        `${userId}@example.test`,
        `unusable:${randomBytes(24).toString("hex")}`,
        role,
      ],
    );
  await app.query(
    "INSERT INTO leetkob.classes (class_id,name,created_by) VALUES ('class-worker','Worker tests',$1)",
    [taId],
  );
  await app.query(
    "INSERT INTO leetkob.class_memberships (class_id,user_id) VALUES ('class-worker',$1)",
    [studentId],
  );
  labId = `lab-${randomBytes(12).toString("hex")}`;
  await app.query(
    `INSERT INTO leetkob.labs (lab_id,class_id,created_by,title,statement,opens_at,deadline)
    VALUES ($1,'class-worker',$2,'Worker fixture','Echo input','2026-01-01','2099-01-01')`,
    [labId, taId],
  );
  for (const i of [1, 2])
    await app.query(
      "INSERT INTO leetkob.test_cases(lab_id,position,input,expected_output) VALUES($1,$2,$3,$3)",
      [labId, i, `${i}\n`],
    );
});
beforeEach(async () => {
  // These tables belong ONLY to this randomly named, disposable test database.
  assert.match(databaseName, /^leetkob_test_[a-f0-9]{24}$/);
  await admin.query(
    "TRUNCATE leetkob.judge_results, leetkob.judge_jobs, leetkob.submissions RESTART IDENTITY",
  );
});
after(async () => {
  if (app) await app.end();
  if (admin) await admin.end();
  if (owner)
    try {
      if (created) {
        assert.match(databaseName, /^leetkob_test_[a-f0-9]{24}$/);
        await owner.query(`DROP DATABASE "${databaseName}"`);
      }
    } finally {
      await owner.end();
    }
});
async function submit(count = 1) {
  const store = createPostgresSubmissionStore(app);
  const receipts = [];
  for (let i = 0; i < count; i++)
    receipts.push(
      await store.enqueue({
        labId,
        actorId: studentId,
        language: "cpp17",
        source: `// attempt ${i}\r\nint main() {return 0;}\r\n`,
        receivedAt: new Date(Date.parse("2026-11-23T10:00:00.000Z") + i),
      }),
    );
  return receipts;
}
const result = {
  verdict: "AC",
  tests: [
    { position: 1, verdict: "AC" },
    { position: 2, verdict: "AC" },
  ],
};
async function expire(claim) {
  await admin.query(
    "UPDATE leetkob.judge_jobs SET lease_until = clock_timestamp() - interval '1 second' WHERE job_id = $1",
    [claim.jobId],
  );
}
async function ready(claim) {
  await admin.query(
    "UPDATE leetkob.judge_jobs SET available_at = clock_timestamp() - interval '1 second' WHERE job_id = $1",
    [claim.jobId],
  );
}
async function job(claim) {
  return (
    await app.query("SELECT * FROM leetkob.judge_jobs WHERE job_id = $1", [
      claim.jobId,
    ])
  ).rows[0];
}

test("concurrent claims are disjoint and omit identity/secrets from judge payload", async () => {
  await submit(4);
  const claims = (
    await Promise.all(Array.from({ length: 8 }, () => queue.claim(30_000)))
  ).filter(Boolean);
  assert.equal(claims.length, 4);
  assert.equal(new Set(claims.map((c) => c.jobId)).size, 4);
  assert.equal(new Set(claims.map((c) => c.token)).size, 4);
  for (const claim of claims) {
    assert.equal(claim.attempt, 1);
    assert.deepEqual(Object.keys(claim.payload).sort(), [
      "language",
      "limits",
      "source",
      "submissionId",
      "tests",
    ]);
    assert.deepEqual(
      claim.payload.tests.map((t) => t.position),
      [1, 2],
    );
    assert.match(claim.payload.source, /\r\n/);
    assert.equal((await job(claim)).status, "running");
  }
});
test("claim skips a row locked by another database transaction", async () => {
  const receipts = await submit(2);
  const blocker = await app.connect();
  try {
    await blocker.query("BEGIN");
    await blocker.query(
      "SELECT 1 FROM leetkob.judge_jobs WHERE submission_id = $1 FOR UPDATE",
      [receipts[0].submissionId],
    );
    const claimed = await queue.claim(30_000);
    assert.equal(claimed.payload.submissionId, receipts[1].submissionId);
  } finally {
    await blocker.query("ROLLBACK");
    blocker.release();
  }
});
test("lease renewal extends ownership; expired renewal cannot resurrect it", async () => {
  await submit();
  const claim = await queue.claim(1000);
  const before = (await job(claim)).lease_until;
  assert.equal(await queue.renew(claim, 30_000), true);
  assert.ok((await job(claim)).lease_until > before);
  await expire(claim);
  assert.equal(await queue.renew(claim, 30_000), false);
  assert.equal(await queue.complete(claim, result), false);
  assert.equal(await queue.fail(claim, "judge-error"), false);
});
test("reclaimed jobs fence stale owners and store only one effective result", async () => {
  await submit();
  const first = await queue.claim(30_000);
  await expire(first);
  const second = await queue.claim(30_000);
  assert.equal(second.jobId, first.jobId);
  assert.notEqual(second.token, first.token);
  assert.equal(second.attempt, 2);
  assert.equal(await queue.complete(first, result), false);
  assert.equal(await queue.renew(first, 30_000), false);
  assert.equal(await queue.fail(first, "judge-error"), false);
  assert.equal(await queue.complete(second, result), true);
  assert.equal(await queue.complete(second, result), false);
  assert.equal(await queue.claim(30_000), undefined);
  const stored = await app.query(
    "SELECT verdict,tests FROM leetkob.judge_results",
  );
  assert.deepEqual(stored.rows, [result]);
  const completed = await job(second);
  assert.equal(completed.status, "completed");
  assert.equal(completed.claim_token, null);
  assert.equal(completed.lease_until, null);
});
test("result insert failure rolls back completed status and permits retry", async () => {
  await submit();
  const claim = await queue.claim(30_000);
  await admin.query(
    `CREATE FUNCTION leetkob.reject_result() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic result failure'; END $$`,
  );
  await admin.query(
    "CREATE TRIGGER reject_result BEFORE INSERT ON leetkob.judge_results FOR EACH ROW EXECUTE FUNCTION leetkob.reject_result()",
  );
  try {
    await assert.rejects(
      queue.complete(claim, result),
      /synthetic result failure/,
    );
    assert.equal((await job(claim)).status, "running");
    assert.equal(
      (await app.query("SELECT count(*)::int AS n FROM leetkob.judge_results"))
        .rows[0].n,
      0,
    );
  } finally {
    await admin.query("DROP TRIGGER reject_result ON leetkob.judge_results");
    await admin.query("DROP FUNCTION leetkob.reject_result()");
  }
  assert.equal(await queue.complete(claim, result), true);
});
test("persistence rejects malformed output and uses database test positions, not caller payload", async () => {
  await submit();
  const claim = await queue.claim(30_000);
  await assert.rejects(
    queue.complete(claim, { ...result, deduction: 10 }),
    /Invalid judge result/,
  );
  const tampered = { ...claim, payload: { ...claim.payload, tests: [] } };
  await assert.rejects(
    queue.complete(tampered, { verdict: "AC", tests: [] }),
    /Invalid judge result/,
  );
  assert.equal((await job(claim)).status, "running");
  assert.equal(await queue.complete(claim, { verdict: "CE", tests: [] }), true);
});
test("fail retries with delay and exhausts three attempts without fabricating a judge verdict", async () => {
  await submit();
  for (const attempt of [1, 2, 3]) {
    const claim = await queue.claim(30_000);
    assert.equal(claim.attempt, attempt);
    assert.equal(await queue.fail(claim, "judge-error"), true);
    assert.equal(
      (await job(claim)).status,
      attempt === 3 ? "failed" : "queued",
    );
    assert.equal(await queue.claim(30_000), undefined);
    await ready(claim);
  }
  assert.equal(await queue.claim(30_000), undefined);
  assert.equal(
    (await app.query("SELECT count(*)::int AS n FROM leetkob.judge_results"))
      .rows[0].n,
    0,
  );
});
test("expired final lease is terminal and cleanup never loops through a fourth claim", async () => {
  await submit();
  let claim;
  for (const attempt of [1, 2, 3]) {
    claim = await queue.claim(30_000);
    assert.equal(claim.attempt, attempt);
    await expire(claim);
  }
  assert.equal(await queue.claim(30_000), undefined);
  const row = await job(claim);
  assert.equal(row.status, "failed");
  assert.equal(row.last_error, "lease-expired");
  assert.equal(row.attempts, 3);
});
test("new pool recovers an abandoned claim after expiry", async () => {
  await submit();
  const first = await queue.claim(30_000);
  await expire(first);
  const fresh = createDatabasePool(appConnection);
  try {
    const replacement = createPostgresWorkerQueue(fresh);
    const claim = await replacement.claim(30_000);
    assert.equal(claim.jobId, first.jobId);
    assert.equal(await replacement.complete(claim, result), true);
  } finally {
    await fresh.end();
  }
});

for (const operation of ["renew", "fail", "complete"]) {
  test(`${operation} rechecks expiry after waiting for a database row lock`, async () => {
    await submit();
    const claim = await queue.claim(30_000);
    const blocker = await app.connect();
    let pending;
    try {
      await blocker.query("BEGIN");
      await blocker.query(
        "SELECT 1 FROM leetkob.judge_jobs WHERE job_id = $1 FOR UPDATE",
        [claim.jobId],
      );
      const {
        rows: [{ pid }],
      } = await blocker.query("SELECT pg_backend_pid() AS pid");
      pending =
        operation === "renew"
          ? queue.renew(claim, 30_000)
          : operation === "fail"
            ? queue.fail(claim, "judge-error")
            : queue.complete(claim, result);
      const deadline = Date.now() + 5000;
      let blocked = false;
      while (Date.now() < deadline) {
        const observed = await admin.query(
          "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND $1::int = ANY(pg_blocking_pids(pid))) AS blocked",
          [pid],
        );
        if (observed.rows[0].blocked) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.ok(blocked, "Worker must actually wait on the locked job.");
      await blocker.query(
        "UPDATE leetkob.judge_jobs SET lease_until = clock_timestamp() - interval '1 second' WHERE job_id = $1",
        [claim.jobId],
      );
      await blocker.query("COMMIT");
      assert.equal(await pending, false);
      assert.equal((await job(claim)).status, "running");
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
      if (pending) await pending;
    }
  });
}
