import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { once } from "node:events";
import { before, beforeEach, after, test } from "node:test";
import { createDatabasePool } from "../src/db/pool.ts";
import { migrate } from "../src/db/migrate.ts";
import { loadRootEnv } from "../src/config/env.ts";
import { createPostgresSubmissionStore } from "../src/modules/submissions/submission.repository.ts";
import {
  createPostgresWorkerQueue,
  loadConstraintContext,
  loadModelContext,
  createModelAllowance,
} from "../src/worker/worker.repository.ts";
import { checkHardRules } from "../src/checker/hard-rules.ts";
import { createApp } from "../src/app.ts";
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from "@opentelemetry/sdk-trace";
import { createSubmissionTelemetry } from "../src/observability/submission-telemetry.ts";
import { processNextJob } from "../src/worker/worker.service.ts";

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
    `TRUNCATE leetkob.submission_appeal_decisions,
              leetkob.submission_appeals,
     leetkob.published_grades,
     leetkob.review_events,
     leetkob.review_decisions,
     leetkob.judge_results,
     leetkob.judge_jobs,
     leetkob.submissions RESTART IDENTITY`,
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

test("a submission keeps one trace through PostgreSQL and two worker attempts", async (t) => {
  const lines = [];
  function observe(service) {
    const exporter = new InMemorySpanExporter();
    const telemetry = createSubmissionTelemetry(service, {
      processors: [new SimpleSpanProcessor({ exporter })],
      writeLog: (line) => lines.push(line),
    });
    t.after(() => telemetry.shutdown());
    return { telemetry, exporter };
  }
  const api = observe("api");
  const worker = observe("worker");
  const token = "synthetic-test-bearer";
  const source = "int main(){return 0;} // private-source";
  const forgedTraceId = "a".repeat(32);
  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: (candidate) =>
      candidate === token ? { userId: studentId, role: "student" } : undefined,
    submissionStore: createPostgresSubmissionStore(app),
    submissionTelemetry: api.telemetry,
  }).listen(0, "127.0.0.1");
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  await once(server, "listening");
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/labs/${labId}/submissions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        traceparent: `00-${forgedTraceId}-${"b".repeat(16)}-01`,
      },
      body: JSON.stringify({ language: "cpp17", source }),
    },
  );
  assert.equal(response.status, 202);
  const { submissionId, traceparent } = await response.json();
  assert.equal(traceparent, undefined);
  const [http, enqueue] = ["submission.http", "queue.enqueue"].map((name) =>
    api.exporter.getFinishedSpans().find((span) => span.name === name),
  );
  const traceId = http.spanContext().traceId;
  assert.notEqual(traceId, forgedTraceId);
  assert.equal(enqueue.parentSpanContext.spanId, http.spanContext().spanId);
  const job = await app.query(
    "SELECT traceparent FROM leetkob.judge_jobs WHERE submission_id = $1",
    [submissionId],
  );
  assert.equal(
    job.rows[0].traceparent,
    `00-${traceId}-${enqueue.spanContext().spanId}-01`,
  );

  const options = { queue, telemetry: worker.telemetry };
  const privateError = "private failure payload";
  assert.equal(
    await processNextJob({
      ...options,
      judge: async () => {
        throw new Error(privateError);
      },
    }),
    "retry",
  );
  await app.query(
    "UPDATE leetkob.judge_jobs SET available_at = clock_timestamp() WHERE submission_id = $1",
    [submissionId],
  );
  assert.equal(
    await processNextJob({ ...options, judge: async () => result }),
    "completed",
  );
  const workerSpans = worker.exporter.getFinishedSpans();
  const attempts = workerSpans.filter((span) => span.name === "worker.process");
  assert.deepEqual(
    attempts.map((span) => span.attributes.outcome),
    ["retry", "completed"],
  );
  for (const attempt of attempts) {
    assert.equal(attempt.spanContext().traceId, traceId);
    assert.equal(
      attempt.parentSpanContext.spanId,
      enqueue.spanContext().spanId,
    );
    const children = workerSpans.filter(
      (span) => span.parentSpanContext.spanId === attempt.spanContext().spanId,
    );
    assert.ok(children.some((span) => span.name === "judge.sandbox"));
    assert.ok(children.some((span) => span.name.startsWith("result.")));
  }
  for (const entry of lines.map((line) => JSON.parse(line))) {
    assert.equal(entry.traceId, traceId);
    assert.equal(entry.submissionId, submissionId);
    assert.ok(entry.service.startsWith("leetkob-"));
  }
  const exported = JSON.stringify([
    lines,
    ...[http, enqueue, ...workerSpans].map(({ attributes }) => attributes),
  ]);
  for (const privateData of [token, source, studentId, privateError])
    assert.ok(!exported.includes(privateData));
});

test("a legacy job with no trace context gets a new worker trace", async (t) => {
  const [receipt] = await submit();
  const lines = [];
  const telemetry = createSubmissionTelemetry("worker", {
    processors: [],
    writeLog: (line) => lines.push(JSON.parse(line)),
  });
  t.after(() => telemetry.shutdown());
  assert.equal(
    await processNextJob({ queue, telemetry, judge: async () => result }),
    "completed",
  );
  const worker = lines.find((line) => line.event === "worker.process");
  assert.equal(worker.submissionId, receipt.submissionId);
  assert.match(worker.traceId, /^[0-9a-f]{32}$/);
  assert.equal(worker.parentSpanId, undefined);
});
for (const verdict of ["AC", "WA", "TLE", "MLE", "RE", "CE"])
  test(`student GET returns persisted ${verdict} without private judge or AI data`, async () => {
    const [receipt] = await submit();
    const claim = await queue.claim(30000);
    const judged = {
      verdict,
      tests:
        verdict === "CE"
          ? []
          : [
              { position: 1, verdict: "AC" },
              { position: 2, verdict },
            ],
    };
    assert.equal(await queue.complete(claim, judged), true);
    if (verdict === "AC")
      await admin.query(
        `UPDATE leetkob.judge_results
         SET
           hard_rules = $2::jsonb,
           semantic_review = $2::jsonb
         WHERE job_id = $1`,
        [claim.jobId, JSON.stringify({ private: "PRIVATE_AI_REPORT" })],
      );
    const identities = {
      owner: { userId: studentId, role: "student", classIds: [] },
      other: { userId: randomUUID(), role: "student", classIds: [] },
      ta: { userId: studentId, role: "ta", classIds: [] },
      admin: { userId: studentId, role: "admin", classIds: [] },
    };
    const server = createApp({
      labs: [],
      reviews: [],
      authenticate: (t) => identities[t],
      submissionStore: createPostgresSubmissionStore(app),
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const url = `http://127.0.0.1:${server.address().port}/submissions/${receipt.submissionId}`;
      const response = await fetch(url, {
        headers: { Authorization: "Bearer owner" },
      });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.deepEqual(body, {
        ...receipt,
        status: "completed",
        result: judged,
      });
      for (const secret of [
        "PRIVATE_AI_REPORT",
        "private input",
        "private output",
        "source",
        "claim_token",
        "hard_rules",
        "semantic_review",
        "deduction",
        "marks",
      ])
        assert.ok(!JSON.stringify(body).includes(secret));
      assert.equal(
        (await fetch(url, { headers: { Authorization: "Bearer other" } }))
          .status,
        404,
      );
      for (const token of ["ta", "admin"])
        assert.equal(
          (await fetch(url, { headers: { Authorization: `Bearer ${token}` } }))
            .status,
          403,
        );
      await app.query(
        `DELETE FROM leetkob.class_memberships
         WHERE class_id = 'class-worker'
           AND user_id = $1`,
        [studentId],
      );
      try {
        assert.equal(
          (await fetch(url, { headers: { Authorization: "Bearer owner" } }))
            .status,
          403,
        );
      } finally {
        await app.query(
          "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-worker',$1)",
          [studentId],
        );
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
test("student GET fails closed on corrupted result and omits result for nonterminal state", async () => {
  const [receipt] = await submit();
  const claim = await queue.claim(30000);
  await queue.complete(claim, result);
  const store = createPostgresSubmissionStore(app);
  await admin.query(
    "UPDATE leetkob.judge_jobs SET status='queued' WHERE job_id=$1",
    [claim.jobId],
  );
  assert.deepEqual(
    await store.getOwn(receipt.submissionId, studentId),
    receipt,
  );
  await admin.query(
    "UPDATE leetkob.judge_jobs SET status='completed' WHERE job_id=$1",
    [claim.jobId],
  );
  await admin.query(
    `UPDATE leetkob.judge_results
     SET
       tests = '[{"position":1,"verdict":"AC","input":"PRIVATE"}]'::jsonb
     WHERE job_id = $1`,
    [claim.jobId],
  );
  await assert.rejects(
    store.getOwn(receipt.submissionId, studentId),
    /Invalid judge result/,
  );
});
test("model allowance is atomic across independent pools and survives recreation", async () => {
  await admin.query("DELETE FROM leetkob.model_lab_usage WHERE lab_id=$1", [
    labId,
  ]);
  const other = createDatabasePool(appConnection);
  await assert.rejects(
    app.query("DELETE FROM leetkob.model_lab_usage WHERE lab_id=$1", [labId]),
    { code: "42501" },
  );
  try {
    const attempts = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        createModelAllowance(i % 2 ? other : app, labId, 3)(),
      ),
    );
    assert.equal(attempts.filter(Boolean).length, 3);
    assert.equal(await createModelAllowance(app, labId, 3)(), false);
    assert.equal(
      (
        await app.query(
          `SELECT calls
           FROM leetkob.model_lab_usage
           WHERE lab_id = $1`,
          [labId],
        )
      ).rows[0].calls,
      3,
    );
  } finally {
    await other.end();
    await admin.query("DELETE FROM leetkob.model_lab_usage WHERE lab_id=$1", [
      labId,
    ]);
  }
});
test("model-off proposals persist privately and stale statement cannot complete", async () =>
  withRuleFixture(async () => {
    await submit();
    const claim = await queue.claim(30000);
    const context = await loadConstraintContext(
      app,
      claim.payload.submissionId,
    );
    const model = await loadModelContext(app, claim.payload.submissionId);
    assert.ok(model.identities.every((v) => typeof v === "string"));
    const checked = {
      constraints: context.constraints,
      report: checkHardRules(context.source, context.constraints, {
        references: [],
        includes: [],
        uncertainCalls: false,
      }),
      semantic: {
        statement: model.statement,
        report: {
          decisions: [
            {
              constraintId: "C50",
              verdict: "unsure",
              reason: "model-off",
              evidence: [],
              explanation: "",
            },
          ],
          calls: [],
        },
      },
    };
    await app.query(
      "UPDATE leetkob.labs SET statement='Changed' WHERE lab_id=$1",
      [labId],
    );
    try {
      await assert.rejects(
        queue.complete(claim, result, checked),
        /Invalid semantic report/,
      );
    } finally {
      await app.query("UPDATE leetkob.labs SET statement=$2 WHERE lab_id=$1", [
        labId,
        model.statement,
      ]);
    }
    assert.equal(await queue.complete(claim, result, checked), true);
    const stored = (
      await app.query(
        `SELECT semantic_review
         FROM leetkob.judge_results
         WHERE job_id = $1`,
        [claim.jobId],
      )
    ).rows[0];
    assert.deepEqual(stored.semantic_review, checked.semantic);
  }));
async function withRuleFixture(run) {
  await app.query(
    `INSERT INTO leetkob.constraints(lab_id,constraint_id,position,text,deduction_units)
    VALUES($1,'C49',49,'Do not call ` +
      "`std::sort`" +
      `.',300),($1,'C50',50,'Use recursion.',400)`,
    [labId],
  );
  try {
    await run();
  } finally {
    await app.query("DELETE FROM leetkob.constraints WHERE lab_id=$1", [labId]);
  }
}

test("hard-rule context excludes identity and report commits atomically with judge result", async () =>
  withRuleFixture(async () => {
    await submit();
    const claim = await queue.claim(30000);
    const context = await loadConstraintContext(
      app,
      claim.payload.submissionId,
    );
    assert.deepEqual(Object.keys(context).sort(), ["constraints", "source"]);
    const checked = {
      constraints: context.constraints,
      report: checkHardRules(context.source, context.constraints, {
        references: [],
        includes: [],
        uncertainCalls: false,
      }),
    };
    assert.equal(await queue.complete(claim, result, checked), true);
    const saved = (
      await app.query(
        `SELECT hard_rules
         FROM leetkob.judge_results
         WHERE job_id = $1`,
        [claim.jobId],
      )
    ).rows[0];
    assert.deepEqual(saved.hard_rules, checked);
    assert.equal((await job(claim)).status, "completed");
  }));
test("invented hard-rule evidence rolls back completion", async () =>
  withRuleFixture(async () => {
    await submit();
    const claim = await queue.claim(30000);
    const context = await loadConstraintContext(
      app,
      claim.payload.submissionId,
    );
    const checked = {
      constraints: context.constraints,
      report: {
        decisions: [
          {
            constraintId: "C49",
            verdict: "violation",
            reason: "banned-symbol",
            evidence: [{ line: 2, text: "invented" }],
          },
        ],
        semantic: ["C50"],
      },
    };
    await assert.rejects(
      queue.complete(claim, result, checked),
      /Invalid constraint report/,
    );
    assert.equal((await job(claim)).status, "running");
    assert.equal(
      (await app.query("SELECT count(*)::int AS n FROM leetkob.judge_results"))
        .rows[0].n,
      0,
    );
  }));
test("constraint edits invalidate old snapshot before completion", async () =>
  withRuleFixture(async () => {
    await submit();
    const claim = await queue.claim(30000);
    const context = await loadConstraintContext(
      app,
      claim.payload.submissionId,
    );
    const checked = {
      constraints: context.constraints,
      report: checkHardRules(context.source, context.constraints, {
        references: [],
        includes: [],
        uncertainCalls: false,
      }),
    };
    await app.query(
      `UPDATE leetkob.constraints
       SET
         text = 'Do not use \`<algorithm>\`.'
       WHERE lab_id = $1
         AND constraint_id = 'C49'`,
      [labId],
    );
    await assert.rejects(
      queue.complete(claim, result, checked),
      /Invalid constraint report/,
    );
    assert.equal((await job(claim)).status, "running");
  }));
async function expire(claim) {
  await admin.query(
    `UPDATE leetkob.judge_jobs
     SET
       lease_until = clock_timestamp() - interval '1 second'
     WHERE job_id = $1`,
    [claim.jobId],
  );
}
async function ready(claim) {
  await admin.query(
    `UPDATE leetkob.judge_jobs
     SET
       available_at = clock_timestamp() - interval '1 second'
     WHERE job_id = $1`,
    [claim.jobId],
  );
}
async function job(claim) {
  return (
    await app.query(
      `SELECT *
     FROM leetkob.judge_jobs
     WHERE job_id = $1`,
      [claim.jobId],
    )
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
      `SELECT 1
       FROM leetkob.judge_jobs
       WHERE submission_id = $1
       FOR UPDATE`,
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
    `CREATE FUNCTION leetkob.reject_result()
     RETURNS trigger
     LANGUAGE plpgsql
     AS $$
     BEGIN
       RAISE EXCEPTION 'synthetic result failure';
     END
     $$`,
  );
  await admin.query(
    `CREATE TRIGGER reject_result
     BEFORE INSERT ON leetkob.judge_results FOR EACH ROW
     EXECUTE FUNCTION leetkob.reject_result ()`,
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
        `SELECT 1
         FROM leetkob.judge_jobs
         WHERE job_id = $1
         FOR UPDATE`,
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
          `SELECT EXISTS (
               SELECT 1
               FROM pg_stat_activity
               WHERE datname = current_database()
                 AND $1::int = ANY (pg_blocking_pids(pid))
             ) AS blocked`,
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
        `UPDATE leetkob.judge_jobs
         SET
           lease_until = clock_timestamp() - interval '1 second'
         WHERE job_id = $1`,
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

function spawnTestWorker(mode) {
  const child = fork(
    new URL("./fixtures/worker-child.fixture.mjs", import.meta.url),
    [],
    {
      execArgv: ["--import", "tsx"],
      env: Object.fromEntries(
        ["SystemRoot", "PATH", "TEMP", "TMP"]
          .filter((key) => process.env[key])
          .map((key) => [key, process.env[key]]),
      ),
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    },
  );
  // Keep assertions in the parent. Do not print connection strings or child errors.
  const messages = [];
  child.on("message", (message) => messages.push(message));
  child.send({ connectionString: appConnection, mode });
  return {
    child,
    async waitFor(type) {
      const existing = messages.find((message) => message.type === type);
      if (existing) return existing;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          cleanup();
          reject(new Error(`Worker did not report ${type}.`));
        }, 10_000);
        const onMessage = (message) => {
          if (message.type === type) {
            cleanup();
            resolve(message);
          }
        };
        const onExit = () => {
          cleanup();
          reject(new Error(`Worker exited before ${type}.`));
        };
        const cleanup = () => {
          clearTimeout(timer);
          child.off("message", onMessage);
          child.off("exit", onExit);
        };
        child.on("message", onMessage);
        child.on("exit", onExit);
      });
    },
    async exit() {
      return child.exitCode !== null || child.signalCode !== null
        ? [child.exitCode, child.signalCode]
        : once(child, "exit");
    },
    async stop() {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
        await this.exit();
      }
    },
  };
}
test("killed worker process is replaced and only one effective judge result is stored", async () => {
  const [receipt] = await submit();
  const first = spawnTestWorker("hang");
  let second;
  try {
    const started = await first.waitFor("judging");
    assert.equal(started.submissionId, receipt.submissionId);
    await first.stop();
    const abandoned = (
      await app.query(
        `SELECT *
         FROM leetkob.judge_jobs
         WHERE submission_id = $1`,
        [receipt.submissionId],
      )
    ).rows[0];
    assert.equal(abandoned.status, "running");
    assert.equal(abandoned.attempts, 1);
    // Move only this test lease into the past rather than sleeping 30 seconds.
    await admin.query(
      `UPDATE leetkob.judge_jobs
       SET
         lease_until = clock_timestamp() - interval '1 second'
       WHERE job_id = $1`,
      [abandoned.job_id],
    );
    second = spawnTestWorker("finish");
    await second.waitFor("completed");
    assert.equal((await second.exit())[0], 0);
    const stored = await app.query(
      `SELECT
         verdict,
         tests
       FROM leetkob.judge_results
       WHERE submission_id = $1`,
      [receipt.submissionId],
    );
    assert.deepEqual(stored.rows, [result]);
    const final = (
      await app.query(
        `SELECT
           status,
           attempts
         FROM leetkob.judge_jobs
         WHERE job_id = $1`,
        [abandoned.job_id],
      )
    ).rows[0];
    assert.deepEqual(final, { status: "completed", attempts: 2 });
    assert.equal(
      await queue.complete(
        { jobId: abandoned.job_id, token: abandoned.claim_token },
        result,
      ),
      false,
    );
  } finally {
    await first.stop();
    await second?.stop();
  }
});
test("graceful process cancellation leaves the running lease recoverable without storing a result", async () => {
  await submit();
  const worker = spawnTestWorker("hang");
  try {
    await worker.waitFor("judging");
    worker.child.send({ type: "stop" });
    assert.equal((await worker.exit())[0], 0);
    const abandoned = (await app.query("SELECT status FROM leetkob.judge_jobs"))
      .rows[0];
    assert.equal(abandoned.status, "running");
    assert.equal(
      (await app.query("SELECT count(*)::int AS n FROM leetkob.judge_results"))
        .rows[0].n,
      0,
    );
  } finally {
    await worker.stop();
  }
});

test("judging after the deadline remains valid and never changes the counted attempt", async () => {
  const receipts = await submit(2);
  await app.query(
    `UPDATE leetkob.labs
     SET
       deadline = '2026-11-23T10:00:01.000Z'
     WHERE lab_id = $1`,
    [labId],
  );
  try {
    const first = await queue.claim(30_000);
    const last = await queue.claim(30_000);
    assert.equal(last.payload.submissionId, receipts[1].submissionId);
    assert.equal(
      await queue.complete(last, {
        verdict: "WA",
        tests: [
          { position: 1, verdict: "WA" },
          { position: 2, verdict: "AC" },
        ],
      }),
      true,
    );
    assert.equal(await queue.complete(first, result), true);
    const counted = await app.query(
      `SELECT submission_id
       FROM leetkob.submissions
       WHERE lab_id = $1
         AND student_id = $2
       ORDER BY
         submitted_at DESC,
         submission_no DESC
       LIMIT 1`,
      [labId, studentId],
    );
    assert.equal(counted.rows[0].submission_id, receipts[1].submissionId);
    const receipt = await createPostgresSubmissionStore(app).getOwn(
      receipts[1].submissionId,
      studentId,
    );
    assert.equal(receipt.status, "completed");
    assert.deepEqual(Object.keys(receipt).sort(), [
      "labId",
      "language",
      "result",
      "status",
      "submissionId",
      "submittedAt",
    ]);
    assert.deepEqual(receipt.result, {
      verdict: "WA",
      tests: [
        { position: 1, verdict: "WA" },
        { position: 2, verdict: "AC" },
      ],
    });
  } finally {
    await app.query(
      "UPDATE leetkob.labs SET deadline = '2099-01-01' WHERE lab_id = $1",
      [labId],
    );
  }
});
