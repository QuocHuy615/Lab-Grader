import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { before, after, beforeEach, test } from "node:test";
import { createDatabasePool } from "../src/db/pool.ts";
import { migrate } from "../src/db/migrate.ts";
import { loadRootEnv } from "../src/config/env.ts";
import { createApp } from "../src/app.ts";
import { createPostgresReviewStore } from "../src/modules/reviews/ta-review.repository.ts";
import { createPostgresSubmissionStore } from "../src/modules/submissions/submission.repository.ts";
import { createPostgresWorkerQueue } from "../src/worker/worker.repository.ts";
loadRootEnv(true);
const databaseName = `leetkob_test_${randomBytes(12).toString("hex")}`;
const ta = randomUUID(),
  otherTa = randomUUID(),
  student = randomUUID(),
  studentWithoutSubmission = randomUUID(),
  adminId = randomUUID();
const labId = `lab-${randomBytes(12).toString("hex")}`,
  otherLab = `lab-${randomBytes(12).toString("hex")}`;
let owner,
  admin,
  app,
  store,
  server,
  base,
  connection,
  created = false,
  sequence = 0;
function local(value) {
  assert.ok(value);
  const u = new URL(value);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(u.hostname));
  return u;
}
before(async () => {
  const ownerUrl = local(
      process.env.DATABASE_TEST_ADMIN_URL ?? process.env.DATABASE_ADMIN_URL,
    ),
    appUrl = local(process.env.DATABASE_TEST_URL ?? process.env.DATABASE_URL);
  assert.equal(ownerUrl.host, appUrl.host);
  owner = createDatabasePool(ownerUrl.toString());
  await owner.query(`CREATE DATABASE "${databaseName}"`);
  created = true;
  ownerUrl.pathname = appUrl.pathname = `/${databaseName}`;
  connection = appUrl.toString();
  admin = createDatabasePool(ownerUrl.toString());
  app = createDatabasePool(connection);
  await migrate(admin);
  for (const [id, role] of [
    [ta, "ta"],
    [otherTa, "ta"],
    [student, "student"],
    [studentWithoutSubmission, "student"],
    [adminId, "admin"],
  ])
    await app.query(
      "INSERT INTO leetkob.users(user_id,email,password_hash,role) VALUES($1,$2,$3,$4)",
      [
        id,
        `${id}@example.test`,
        `unusable:${randomBytes(24).toString("hex")}`,
        role,
      ],
    );
  for (const [id, creator] of [
    ["class-review", ta],
    ["class-other", otherTa],
  ])
    await app.query(
      "INSERT INTO leetkob.classes(class_id,name,created_by) VALUES($1,'Review fixture',$2)",
      [id, creator],
    );
  for (const id of [ta, student, studentWithoutSubmission])
    await app.query(
      "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-review',$1)",
      [id],
    );
  await app.query(
    "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-other',$1)",
    [otherTa],
  );
  for (const [id, cls, creator] of [
    [labId, "class-review", ta],
    [otherLab, "class-other", otherTa],
  ]) {
    await app.query(
      `INSERT INTO
         leetkob.labs (lab_id, class_id, created_by, title, statement, opens_at, deadline)
       VALUES (
           $1,
           $2,
           $3,
           'Review lab',
           'Review fixture',
           '2026-01-01',
           '2099-01-01'
         )`,
      [id, cls, creator],
    );
    await app.query(
      `INSERT INTO
         leetkob.constraints (lab_id, constraint_id, position, text, deduction_units)
       VALUES
         ($1, 'C1', 1, $2, 300),
         ($1, 'C2', 2, 'Use recursion.', 400)`,
      [id, "Do not call `std::sort`."],
    );
    await app.query(
      `INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output)
       VALUES ($1, 1, 'private test', 'private expected')`,
      [id],
    );
  }
  store = createPostgresReviewStore(app);
  const identities = {
    ta: { userId: ta, role: "ta", classIds: ["class-review"] },
    other: { userId: otherTa, role: "ta", classIds: ["class-other"] },
    student: { userId: student, role: "student", classIds: ["class-review"] },
    admin: { userId: adminId, role: "admin", classIds: [] },
  };
  server = createApp({
    labs: [],
    reviews: [],
    authenticate: (token) => identities[token],
    reviewStore: store,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(async () => {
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
  if (server) await new Promise((resolve) => server.close(resolve));
  if (app) await app.end();
  if (admin) await admin.end();
  if (owner)
    try {
      if (created) await owner.query(`DROP DATABASE "${databaseName}"`);
    } finally {
      await owner.end();
    }
});
const source = "int main() { return 0; }";
async function submit(
  actor = student,
  verdict = "AC",
  hard = "violation",
  semantic = "unsure",
  withReport = true,
) {
  const receipt = await createPostgresSubmissionStore(app).enqueue({
    labId,
    actorId: actor,
    language: "cpp17",
    source,
    receivedAt: new Date(Date.parse("2026-11-24T01:00:00Z") + sequence++),
  });
  const queue = createPostgresWorkerQueue(app),
    claim = await queue.claim(30000);
  const checked = {
    constraints: [
      { constraintId: "C1", text: "Do not call `std::sort`." },
      { constraintId: "C2", text: "Use recursion." },
    ],
    report: {
      decisions: [
        {
          constraintId: "C1",
          verdict: hard,
          reason:
            hard === "violation"
              ? "banned-symbol"
              : hard === "pass"
                ? "no-banned-symbol"
                : "analysis-unavailable",
          evidence: hard === "violation" ? [{ line: 1, text: source }] : [],
        },
      ],
      semantic: ["C2"],
    },
    semantic: {
      statement: "Review fixture",
      report: {
        decisions: [
          {
            constraintId: "C2",
            verdict: semantic,
            evidence:
              semantic === "violation" ? [{ line: 1, text: source }] : [],
            reason: semantic === "unsure" ? "model-off" : "model-decision",
            explanation: semantic === "unsure" ? "" : "Synthetic fixture",
          },
        ],
        calls:
          semantic === "unsure"
            ? []
            : [
                {
                  constraintId: "C2",
                  input: {
                    statement: "Review fixture",
                    constraint: { constraintId: "C2", text: "Use recursion." },
                    code: [{ line: 1, text: source }],
                  },
                  metadata: {
                    requestId: null,
                    model: null,
                    inputTokens: null,
                    outputTokens: null,
                  },
                  elapsedMs: 1,
                  outcome: "model-decision",
                },
              ],
      },
    },
  };
  await queue.complete(
    claim,
    { verdict, tests: [{ position: 1, verdict }] },
    verdict === "AC" && withReport ? checked : undefined,
  );
  return receipt;
}
const get = (path, token = "ta", options = {}) =>
  fetch(base + path, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...options.headers },
  });
test("publish refuses an open lab even when no reviews are pending", async () => {
  const response = await get(`/labs/${labId}/publish`, "ta", {
    method: "POST",
  });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).type, "urn:leetkob:problem:conflict");

  const lab = await app.query(
    `SELECT published_at
     FROM leetkob.labs
     WHERE lab_id = $1`,
    [labId],
  );
  assert.equal(lab.rows[0].published_at, null);
});

test("publish waits for the last submitted attempt and skips enrolled students without a submission", async (t) => {
  await submit(student, "AC");
  const latest = await createPostgresSubmissionStore(app).enqueue({
    labId,
    actorId: student,
    language: "cpp17",
    source,
    receivedAt: new Date(Date.parse("2026-11-24T01:00:00Z") + sequence++),
  });
  await admin.query(
    `UPDATE leetkob.labs
     SET
       deadline = '2026-11-25T00:00:00Z'
     WHERE lab_id = $1`,
    [labId],
  );
  t.after(() =>
    admin.query(
      `UPDATE leetkob.labs
       SET
         deadline = '2099-01-01',
         published_at = NULL,
         published_by = NULL
       WHERE lab_id = $1`,
      [labId],
    ),
  );

  const publish = () => get(`/labs/${labId}/publish`, "ta", { method: "POST" });
  const readGrades = async () =>
    (
      await app.query(
        `SELECT
           user_id,
           submission_id,
           final_score_units,
           verdict
         FROM leetkob.published_grades
         WHERE lab_id = $1`,
        [labId],
      )
    ).rows;

  const pending = await publish();
  assert.equal(pending.status, 409);
  assert.deepEqual(await readGrades(), []);

  const queue = createPostgresWorkerQueue(app);
  const claim = await queue.claim(30000);
  assert.equal(claim.payload.submissionId, latest.submissionId);
  assert.equal(
    await queue.complete(claim, {
      verdict: "WA",
      tests: [{ position: 1, verdict: "WA" }],
    }),
    true,
  );

  const responses = await Promise.all([publish(), publish()]);
  for (const response of responses) assert.equal(response.status, 200);
  const publications = await Promise.all(
    responses.map((response) => response.json()),
  );
  assert.ok(publications.every((publication) => publication.gradedCount === 1));
  assert.equal(
    publications.filter((publication) => publication.alreadyPublished).length,
    1,
  );
  assert.deepEqual(await readGrades(), [
    {
      user_id: student,
      submission_id: latest.submissionId,
      final_score_units: 0,
      verdict: "WA",
    },
  ]);
});

test("real queue projects existing reports read-only and omits identity, tests and provider logs", async () => {
  await submit();
  const path = `/labs/${labId}/review-queue`;
  const response = await get(path);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.pagination.total, 2);
  assert.deepEqual(data.items.map((i) => i.verdict).sort(), [
    "unsure",
    "violation",
  ]);
  assert.deepEqual(await (await get(path)).json(), data);
  assert.ok(data.items.every((i) => i.deduction === 3 || i.deduction === 4));
  for (const secret of [
    "private test",
    "private expected",
    "source",
    "metadata",
    "email",
    "password",
    "calls",
  ])
    assert.ok(!JSON.stringify(data).includes(secret));
  assert.equal(
    (await app.query("SELECT count(*)::int AS n FROM leetkob.review_decisions"))
      .rows[0].n,
    0,
  );
  assert.equal(
    (await store.list(labId, ta, { page: 999, pageSize: 20 })).pagination.total,
    2,
  );
});
test("fresh role and assignment protect real list/detail/decisions", async () => {
  await submit();
  const item = (await store.list(labId, ta, { page: 1, pageSize: 20 }))
    .items[0];
  for (const token of ["other", "student", "admin"])
    assert.equal(
      (await get(`/labs/${labId}/reviews/${item.reviewId}`, token)).status,
      403,
    );
  assert.equal((await get(`/labs/${otherLab}/review-queue`)).status, 403);
  assert.equal((await get("/labs/lab-missing/review-queue")).status, 404);
  await app.query(
    `DELETE FROM leetkob.class_memberships
     WHERE class_id = 'class-review'
       AND user_id = $1`,
    [ta],
  );
  try {
    assert.equal((await get(`/labs/${labId}/review-queue`)).status, 403);
  } finally {
    await app.query(
      "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-review',$1)",
      [ta],
    );
  }
  await app.query("UPDATE leetkob.users SET role='student' WHERE user_id=$1", [
    ta,
  ]);
  try {
    assert.equal((await get(`/labs/${labId}/review-queue`)).status, 403);
  } finally {
    await app.query("UPDATE leetkob.users SET role='ta' WHERE user_id=$1", [
      ta,
    ]);
  }
});
test("latest pending or non-AC submission suppresses old AC; old review detail cannot be decided", async () => {
  await submit();
  const old = (await store.list(labId, ta, { page: 1, pageSize: 20 })).items[0];
  await submit(student, "WA");
  assert.equal(
    (await store.list(labId, ta, { page: 1, pageSize: 20 })).pagination.total,
    0,
  );
  assert.equal(
    (await get(`/labs/${labId}/reviews/${old.reviewId}`)).status,
    404,
  );
  await submit();
  await createPostgresSubmissionStore(app).enqueue({
    labId,
    actorId: student,
    language: "cpp17",
    source,
    receivedAt: new Date(Date.parse("2026-11-24T01:00:00Z") + sequence++),
  });
  assert.equal(
    (await store.list(labId, ta, { page: 1, pageSize: 20 })).pagination.total,
    0,
  );
});
test("pass sample is ceil(10 percent of pairs), stable on reads and pool restart; unsampled detail stays accessible", async () => {
  const students = [student];
  for (let i = 0; i < 10; i++) {
    const id = randomUUID();
    students.push(id);
    await app.query(
      `INSERT INTO leetkob.users (user_id, email, password_hash, role)
       VALUES ($1, $2, 'unusable-fixture-hash', 'student')`,
      [id, `${id}@example.test`],
    );
    await app.query(
      "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-review',$1)",
      [id],
    );
  }
  const receipts = [];
  for (const [index, id] of students.entries()) {
    const receipt = await submit(id, "AC", "pass", "pass");
    receipts.push(receipt);
    const fixedSeed = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
    await admin.query(
      "UPDATE leetkob.judge_results SET review_random=$1 WHERE submission_id=$2",
      [fixedSeed, receipt.submissionId],
    );
  }
  const first = await store.list(labId, ta, { page: 1, pageSize: 100 });
  assert.equal(first.pagination.total, 3);
  assert.deepEqual(
    first.items
      .map(
        ({ submissionId, constraintId }) => `${submissionId}:${constraintId}`,
      )
      .sort(),
    [8, 4, 9].map((seed) => `${receipts[seed - 1].submissionId}:C1`).sort(),
  );
  const allResponse = await get(`/labs/${labId}/reviews?pageSize=100`);
  assert.equal(allResponse.status, 200);
  assert.equal((await allResponse.json()).pagination.total, 22);
  assert.ok(first.items.every((i) => i.sampledPass));
  const other = createDatabasePool(connection);
  try {
    assert.deepEqual(
      await createPostgresReviewStore(other).list(labId, ta, {
        page: 1,
        pageSize: 100,
      }),
      first,
    );
  } finally {
    await other.end();
  }
  const ids = await app.query(
    `SELECT
       'review-' || md5(jsonb_build_array(s.submission_id, c.constraint_id)::text) AS id
     FROM leetkob.submissions s
       JOIN leetkob.constraints c USING (lab_id)
     WHERE s.lab_id = $1`,
    [labId],
  );
  const unsampled = ids.rows.find(
    (r) => !first.items.some((i) => i.reviewId === r.id),
  );
  assert.ok(unsampled);
  assert.equal(
    (await store.detail(labId, unsampled.id, ta)).sampledPass,
    false,
  );
  const d = await store.detail(labId, first.items[0].reviewId, ta);
  await store.decide(labId, d.reviewId, ta, {
    verdict: "pass",
    evidence: [],
    reason: "Checked sample",
    expectedVersion: d.version,
    expectedRevision: d.revision,
  });
  assert.equal(
    (await store.list(labId, ta, { page: 1, pageSize: 100 })).pagination.total,
    2,
  );
});
test("TA decisions are atomic, version fenced, auditable and never change model proposals", async () => {
  await submit();
  const first = (await store.list(labId, ta, { page: 1, pageSize: 20 }))
      .items[0],
    d = await store.detail(labId, first.reviewId, ta);
  const input = {
    verdict: "violation",
    evidence: [{ line: 1, text: source }],
    reason: "TA confirmed",
    expectedVersion: 1,
    expectedRevision: d.revision,
  };
  const outcomes = await Promise.allSettled([
    store.decide(labId, d.reviewId, ta, input),
    store.decide(labId, d.reviewId, ta, input),
  ]);
  assert.equal(outcomes.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    outcomes.find((r) => r.status === "rejected").reason.code,
    "conflict",
  );
  const done = await store.detail(labId, d.reviewId, ta);
  assert.equal(done.status, "completed");
  assert.equal(done.version, 2);
  assert.equal(done.history.length, 1);
  assert.equal(done.history[0].decision.actorId, ta);
  assert.equal(done.verdict, d.verdict);
  const changed = await store.decide(labId, d.reviewId, ta, {
    ...input,
    verdict: "pass",
    evidence: [],
    expectedVersion: 2,
  });
  assert.equal(changed.version, 3);
  assert.equal(changed.history.length, 2);
  assert.equal(changed.history[1].previousVerdict, "violation");
  await assert.rejects(
    app.query("DELETE FROM leetkob.review_events WHERE review_id=$1", [
      d.reviewId,
    ]),
    { code: "42501" },
  );
  await assert.rejects(
    app.query(
      `UPDATE leetkob.review_events
       SET
         reason = 'rewrite'
       WHERE review_id = $1`,
      [d.reviewId],
    ),
    { code: "42501" },
  );
});
test("invented evidence or stale revision produces no audit/decision write", async () => {
  await submit();
  const item = (await store.list(labId, ta, { page: 1, pageSize: 20 }))
      .items[0],
    d = await store.detail(labId, item.reviewId, ta);
  const input = {
    verdict: "violation",
    evidence: [{ line: 1, text: "invented" }],
    reason: "Bad evidence",
    expectedVersion: 1,
    expectedRevision: d.revision,
  };
  await assert.rejects(
    store.decide(labId, d.reviewId, ta, input),
    (e) => e.code === "invalid-request",
  );
  await assert.rejects(
    store.decide(labId, d.reviewId, ta, {
      ...input,
      evidence: [{ line: 1, text: source }],
      expectedRevision: "0".repeat(32),
    }),
    (e) => e.code === "conflict",
  );
  assert.equal((await store.detail(labId, d.reviewId, ta)).version, 1);
});
test("legacy AC without reports is unsure, never omitted or silently passed", async () => {
  await submit(student, "AC", "pass", "pass", false);
  const q = await store.list(labId, ta, { page: 1, pageSize: 20 });
  assert.equal(q.items.length, 2);
  assert.ok(
    q.items.every(
      (i) => i.verdict === "unsure" && i.reason === "report-unavailable",
    ),
  );
});

test("real HTTP decision writes evidence and removes only that pending review", async () => {
  await submit();
  const q = await store.list(labId, ta, { page: 1, pageSize: 20 }),
    d = await store.detail(labId, q.items[0].reviewId, ta);
  const path = `/labs/${labId}/reviews/${d.reviewId}/decisions`;
  const body = {
    verdict: "violation",
    evidence: [{ line: 1, text: source }],
    reason: "Checked original code",
    expectedVersion: d.version,
    expectedRevision: d.revision,
  };
  const denied = await get(path, "other", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "not JSON",
  });
  assert.equal(denied.status, 403);
  const saved = await get(path, "ta", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(saved.status, 200);
  const data = await saved.json();
  assert.equal(data.decision.actorId, ta);
  assert.equal(data.history.length, 1);
  assert.equal(
    (await store.list(labId, ta, { page: 1, pageSize: 20 })).pagination.total,
    1,
  );
  assert.equal(
    (
      await get(path, "ta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    ).status,
    409,
  );
});
test("failed audit insertion rolls back decision, version and queue completion", async () => {
  await submit();
  const item = (await store.list(labId, ta, { page: 1, pageSize: 20 }))
      .items[0],
    d = await store.detail(labId, item.reviewId, ta);
  await admin.query(
    `CREATE FUNCTION leetkob.reject_audit_fixture()
     RETURNS trigger
     LANGUAGE plpgsql
     AS $$
     BEGIN
       RAISE EXCEPTION 'PRIVATE_AUDIT_FAILURE';
     END
     $$`,
  );
  await admin.query(
    `CREATE TRIGGER reject_audit_fixture
     BEFORE INSERT ON leetkob.review_events FOR EACH ROW
     EXECUTE FUNCTION leetkob.reject_audit_fixture ()`,
  );
  try {
    const response = await get(
      `/labs/${labId}/reviews/${d.reviewId}/decisions`,
      "ta",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          verdict: "pass",
          evidence: [],
          reason: "Synthetic rollback check",
          expectedVersion: 1,
          expectedRevision: d.revision,
        }),
      },
    );
    assert.equal(response.status, 500);
    assert.ok(!JSON.stringify(await response.json()).includes("PRIVATE"));
    const current = await store.detail(labId, d.reviewId, ta);
    assert.equal(current.version, 1);
    assert.equal(current.decision, null);
    assert.equal(current.history.length, 0);
  } finally {
    await admin.query(
      "DROP TRIGGER reject_audit_fixture ON leetkob.review_events",
    );
    await admin.query("DROP FUNCTION leetkob.reject_audit_fixture()");
  }
});
test("constraint changes invalidate snapshots and fence an already open decision", async () => {
  await submit();
  const item = (
      await store.list(labId, ta, { page: 1, pageSize: 20 })
    ).items.find((i) => i.constraintId === "C2"),
    d = await store.detail(labId, item.reviewId, ta);
  await app.query(
    `UPDATE leetkob.constraints
     SET
       text = 'Use recursive calls.'
     WHERE lab_id = $1
       AND constraint_id = 'C2'`,
    [labId],
  );
  try {
    const changed = await store.detail(labId, d.reviewId, ta);
    assert.equal(changed.verdict, "unsure");
    assert.equal(changed.reason, "report-unavailable");
    assert.notEqual(changed.revision, d.revision);
    await assert.rejects(
      store.decide(labId, d.reviewId, ta, {
        verdict: "pass",
        evidence: [],
        reason: "Stale decision",
        expectedVersion: 1,
        expectedRevision: d.revision,
      }),
      (e) => e.code === "conflict",
    );
  } finally {
    await app.query(
      `UPDATE leetkob.constraints
       SET
         text = 'Use recursion.'
       WHERE lab_id = $1
         AND constraint_id = 'C2'`,
      [labId],
    );
  }
});
