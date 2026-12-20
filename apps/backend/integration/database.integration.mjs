import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { loadRootEnv } from "../src/config/env.ts";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { createDatabasePool, withTransaction } from "../src/db/pool.ts";
import { migrate } from "../src/db/migrate.ts";
import { createApp } from "../src/app.ts";
import { readQueueMetrics } from "../src/observability/queue-metrics.repository.ts";
import { createPostgresAppealStore } from "../src/modules/appeals/appeal.repository.ts";
import { createPostgresSubmissionStore } from "../src/modules/submissions/submission.repository.ts";
import {
  createAuthService,
  sessionDurationMs,
  tokenHash,
} from "../src/modules/auth/auth.service.ts";
import { createPostgresAuthStore } from "../src/modules/auth/auth.repository.ts";
import {
  seedAccounts,
  seedTestAccounts,
} from "../src/modules/auth/auth.seed.ts";
import {
  createLab,
  createPostgresLabStore,
  LabCreationError,
} from "../src/modules/labs/lab.repository.ts";

// Run explicitly with npm run test:db. Never silently skip missing PostgreSQL.
// Every run creates and drops ONLY its own randomly named test database.
loadRootEnv(true);

const databaseName = `leetkob_test_${randomBytes(12).toString("hex")}`;
let owner;
let admin;
let app;
let appConnection;
let databaseCreated = false;

function localConnection(value) {
  assert.ok(
    value,
    "Run db:init and db:up, or set database test connection URLs.",
  );
  const url = new URL(value);
  assert.ok(
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname),
    "Integration tests accept loopback database hosts only.",
  );
  assert.ok(url.protocol === "postgresql:" || url.protocol === "postgres:");
  return url;
}

before(async () => {
  const ownerUrl = localConnection(
    process.env.DATABASE_TEST_ADMIN_URL ?? process.env.DATABASE_ADMIN_URL,
  );
  const appUrl = localConnection(
    process.env.DATABASE_TEST_URL ?? process.env.DATABASE_URL,
  );
  assert.equal(
    ownerUrl.host,
    appUrl.host,
    "Both roles must use the same server.",
  );
  owner = createDatabasePool(ownerUrl.toString());
  assert.match(databaseName, /^leetkob_test_[a-f0-9]{24}$/);
  await owner.query(`CREATE DATABASE "${databaseName}"`);
  databaseCreated = true;
  ownerUrl.pathname = `/${databaseName}`;
  appUrl.pathname = `/${databaseName}`;
  appConnection = appUrl.toString();
  admin = createDatabasePool(ownerUrl.toString());
  app = createDatabasePool(appConnection);
});

after(async () => {
  if (app) await app.end();
  if (admin) await admin.end();
  if (owner) {
    try {
      if (databaseCreated) {
        assert.match(databaseName, /^leetkob_test_[a-f0-9]{24}$/);
        await owner.query(`DROP DATABASE "${databaseName}"`);
      }
    } finally {
      await owner.end();
    }
  }
});

async function seedClass() {
  return withTransaction(app, async (client) => {
    const userId = randomUUID();
    const classId = `class-${randomBytes(8).toString("hex")}`;
    // A random non-login marker is not a usable credential or a real student.
    await client.query(
      "INSERT INTO leetkob.users (user_id, email, password_hash, role) VALUES ($1, $2, $3, 'ta')",
      [
        userId,
        `${userId}@example.test`,
        `unusable:${randomBytes(24).toString("hex")}`,
      ],
    );
    await client.query(
      "INSERT INTO leetkob.classes (class_id, name, created_by) VALUES ($1, 'Synthetic class', $2)",
      [classId, userId],
    );
    await client.query(
      "INSERT INTO leetkob.class_memberships (class_id, user_id) VALUES ($1, $2)",
      [classId, userId],
    );
    return { userId, classId };
  });
}

async function insertLab(client, fixture, labId) {
  return client.query(
    `INSERT INTO
       leetkob.labs (lab_id, class_id, created_by, title, statement, opens_at, deadline)
     VALUES ($1, $2, $3, 'Synthetic lab', 'Print the input.', $4, $5)
     RETURNING *`,
    [
      labId,
      fixture.classId,
      fixture.userId,
      "2026-11-21T10:00:00.000Z",
      "2026-11-25T14:00:00.000Z",
    ],
  );
}

test("migrations apply once and serialize concurrent runners", async () => {
  const runs = await Promise.all([migrate(admin), migrate(admin)]);
  assert.equal(
    runs.flat().filter((name) => name === "001_lab_foundation.sql").length,
    1,
  );
  assert.equal(
    runs.flat().filter((name) => name === "002_auth_sessions.sql").length,
    1,
  );
  assert.equal(
    runs.flat().filter((name) => name === "003_submissions_queue.sql").length,
    1,
  );
  assert.equal(
    runs.flat().filter((name) => name === "004_worker_leases.sql").length,
    1,
  );
  assert.deepEqual(await migrate(admin), []);
  assert.equal(
    runs.flat().filter((name) => name === "005_hard_rule_reports.sql").length,
    1,
  );
  const history = await admin.query(
    "SELECT name, checksum FROM public.schema_migrations",
  );
  assert.equal(
    runs.flat().filter((name) => name === "006_semantic_reports.sql").length,
    1,
  );
  assert.equal(
    runs.flat().filter((name) => name === "007_ta_review.sql").length,
    1,
  );
  assert.equal(history.rowCount, 15);
  assert.deepEqual(history.rows.map((row) => row.name).sort(), [
    "001_lab_foundation.sql",
    "002_auth_sessions.sql",
    "003_submissions_queue.sql",
    "004_worker_leases.sql",
    "005_hard_rule_reports.sql",
    "006_semantic_reports.sql",
    "007_ta_review.sql",
    "008_user_locks.sql",
    "009_lab_max_score.sql",
    "010_lab_publish.sql",
    "011_user_profile.sql",
    "012_submission_appeals.sql",
    "013_appeal_decisions.sql",
    "014_submission_trace_context.sql",
    "015_queue_metrics.sql",
  ]);
  for (const row of history.rows) assert.match(row.checksum, /^[a-f0-9]{64}$/);
  assert.match(history.rows[0].checksum, /^[a-f0-9]{64}$/);
});

test("queue metrics include delayed jobs and count overdue submissions without results", async () => {
  const now = new Date("2042-04-01T00:00:00Z");
  const secondsAgo = (seconds) => new Date(now.getTime() - seconds * 1000);
  assert.deepEqual(await readQueueMetrics(app, now), {
    waitingJobs: 0,
    oldestWaitingSeconds: 0,
    resultLatencyP50Seconds: null,
    resultLatencyP95Seconds: null,
    sloEligible: 0,
    sloWithinTarget: 0,
  });

  const fixture = await seedClass();
  const labId = `lab-${randomBytes(8).toString("hex")}`;
  await insertLab(app, fixture, labId);

  async function insertSample(
    submittedSecondsAgo,
    status,
    completionSecondsAgo,
  ) {
    const {
      rows: [submission],
    } = await app.query(
      `INSERT INTO leetkob.submissions
         (lab_id, student_id, language, source, submitted_at)
       VALUES ($1, $2, 'cpp17', 'int main() {}', $3)
       RETURNING submission_id`,
      [labId, fixture.userId, secondsAgo(submittedSecondsAgo)],
    );
    const {
      rows: [job],
    } = await app.query(
      `INSERT INTO leetkob.judge_jobs (submission_id, status, created_at, available_at)
       VALUES ($1, $2, $3, $4)
       RETURNING job_id`,
      [
        submission.submission_id,
        status,
        secondsAgo(submittedSecondsAgo),
        secondsAgo(-30),
      ],
    );

    if (completionSecondsAgo !== undefined) {
      await app.query(
        `INSERT INTO leetkob.judge_results
           (job_id, submission_id, verdict, tests, completed_at)
         VALUES ($1, $2, 'WA', '[]', $3)`,
        [
          job.job_id,
          submission.submission_id,
          secondsAgo(completionSecondsAgo),
        ],
      );
    }
  }

  await insertSample(60, "completed", 0);
  await insertSample(180, "completed", 60);
  await insertSample(125, "queued");
  await insertSample(90, "failed");
  await insertSample(15, "queued");
  await insertSample(960, "completed", 930);

  assert.deepEqual(await readQueueMetrics(app, now), {
    waitingJobs: 2,
    oldestWaitingSeconds: 125,
    resultLatencyP50Seconds: 90,
    resultLatencyP95Seconds: 117,
    sloEligible: 4,
    sloWithinTarget: 1,
  });

  // Later migration tests use the same disposable DB and independent data.
  await admin.query(
    `DELETE FROM leetkob.judge_results
     WHERE submission_id IN (
       SELECT submission_id FROM leetkob.submissions WHERE lab_id = $1
     )`,
    [labId],
  );
  await admin.query(
    `DELETE FROM leetkob.judge_jobs
     WHERE submission_id IN (
       SELECT submission_id FROM leetkob.submissions WHERE lab_id = $1
     )`,
    [labId],
  );
  await admin.query("DELETE FROM leetkob.submissions WHERE lab_id = $1", [
    labId,
  ]);
});

test("application role can use tables but cannot manage schema or read migration history", async () => {
  const {
    rows: [role],
  } = await app.query(
    `SELECT
       rolsuper,
       rolcreatedb,
       rolcreaterole,
       rolreplication,
       rolbypassrls
     FROM pg_roles
     WHERE rolname = current_user`,
  );
  assert.deepEqual(role, {
    rolsuper: false,
    rolcreatedb: false,
    rolcreaterole: false,
    rolreplication: false,
    rolbypassrls: false,
  });
  await assert.rejects(
    app.query("CREATE TABLE leetkob.forbidden (id integer)"),
    { code: "42501" },
  );
  await assert.rejects(app.query("SELECT * FROM public.schema_migrations"), {
    code: "42501",
  });
  await assert.rejects(app.query("CREATE DATABASE leetkob_forbidden"), {
    code: "42501",
  });
});

function labInput(fixture) {
  return {
    actorId: fixture.userId,
    classId: fixture.classId,
    title: "  Sorting lab  ",
    statement: " \nPrint the integers in order.\n ",
    opensAt: "2026-11-21T09:00:00.000Z",
    deadline: "2026-11-25T14:00:00.000Z",
    constraints: [
      { text: "  Do not call `std::sort`.  ", deduction: 0.29 },
      { text: "Implement merge sort.", deduction: 10 },
    ],
    tests: [
      { input: " \n3 1 2\r\n", expectedOutput: "1 2 3\n" },
      { input: "", expectedOutput: "" },
    ],
    limits: { cpuTimeSeconds: 3, memoryLimitMb: 128 },
  };
}

function labHttpBody(fixture) {
  const body = labInput(fixture);
  delete body.actorId;
  delete body.classId;
  return body;
}

async function openLabHttp(fixture, store = createPostgresLabStore(app)) {
  const server = createApp({
    labs: [],
    reviews: [],
    labStore: store,
    now: () => new Date("2026-11-21T10:00:00.000Z"),
    // Synthetic identity resolver; no real credentials or login claims.
    authenticate: (token) =>
      token === "integration-ta"
        ? { userId: fixture.userId, role: "ta", classIds: [fixture.classId] }
        : undefined,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    async post(body = labHttpBody(fixture), headers = {}) {
      const response = await fetch(
        `${baseUrl}/classes/${fixture.classId}/labs`,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer integration-ta",
            "Content-Type": "application/json",
            ...headers,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(5000),
        },
      );
      return { response, body: await response.json() };
    },
    async close() {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    },
  };
}

test("HTTP create-lab commits exact private data and survives API/pool recreation", async () => {
  const fixture = await seedClass();
  const input = labHttpBody(fixture);
  let http = await openLabHttp(fixture);
  let first;
  try {
    first = await http.post(input);
    assert.equal(first.response.status, 201);
    assert.equal(Object.hasOwn(first.body, "tests"), false);
    assert.equal(first.body.constraints[0].deduction, 0.29);
    assert.deepEqual(await labCounts(fixture.classId), {
      labs: 1,
      constraints: 2,
      tests: 2,
    });
    const stored = await app.query(
      `SELECT
         input,
         expected_output
       FROM leetkob.test_cases
       WHERE lab_id = $1
       ORDER BY
         position`,
      [first.body.labId],
    );
    assert.deepEqual(
      stored.rows,
      input.tests.map((t) => ({
        input: t.input,
        expected_output: t.expectedOutput,
      })),
    );
  } finally {
    await http.close();
  }

  // New HTTP app and pool, same database; no in-memory lab state is reused.
  const fresh = createDatabasePool(appConnection);
  try {
    http = await openLabHttp(fixture, createPostgresLabStore(fresh));
    try {
      const second = await http.post(input);
      assert.equal(second.response.status, 201);
      assert.notEqual(second.body.labId, first.body.labId);
      assert.equal(
        (
          await fresh.query(
            `SELECT 1
           FROM leetkob.labs
           WHERE lab_id = $1`,
            [first.body.labId],
          )
        ).rowCount,
        1,
      );
      assert.deepEqual(await labCounts(fixture.classId), {
        labs: 2,
        constraints: 4,
        tests: 4,
      });
    } finally {
      await http.close();
    }
  } finally {
    await fresh.end();
  }
});

test("HTTP invalid bodies and unassigned TA fail before writes", async () => {
  const fixture = await seedClass();
  const http = await openLabHttp(fixture);
  try {
    const input = labHttpBody(fixture);
    input.constraints[0].deduction = 0.001;
    assert.equal((await http.post(input)).response.status, 400);
    await app.query(
      `DELETE FROM leetkob.class_memberships
       WHERE class_id = $1
         AND user_id = $2`,
      [fixture.classId, fixture.userId],
    );
    // Wrong media type must not win over a now-revoked assignment.
    assert.equal(
      (await http.post(input, { "Content-Type": "text/plain" })).response
        .status,
      403,
    );
    assert.deepEqual(await labCounts(fixture.classId), {
      labs: 0,
      constraints: 0,
      tests: 0,
    });
  } finally {
    await http.close();
  }
});

for (const change of ["membership", "class"]) {
  test(`HTTP creation rechecks ${change} after successful preflight`, async () => {
    const fixture = await seedClass();
    const real = createPostgresLabStore(app);
    const store = {
      assertCanCreate: (classId, actorId) =>
        real.assertCanCreate(classId, actorId),
      async create(input, clock) {
        await app.query(
          "DELETE FROM leetkob.class_memberships WHERE class_id = $1",
          [fixture.classId],
        );
        if (change === "class")
          await app.query("DELETE FROM leetkob.classes WHERE class_id = $1", [
            fixture.classId,
          ]);
        return real.create(input, clock);
      },
    };
    const http = await openLabHttp(fixture, store);
    try {
      const result = await http.post();
      assert.equal(result.response.status, change === "class" ? 404 : 403);
      assert.deepEqual(await labCounts(fixture.classId), {
        labs: 0,
        constraints: 0,
        tests: 0,
      });
    } finally {
      await http.close();
    }
  });
}

test("HTTP database write failure is sanitized and rolls back lab plus constraints", async () => {
  const fixture = await seedClass();
  // Fault injection exists ONLY in this randomly created test database.
  await admin.query(`CREATE FUNCTION leetkob.fail_test_write() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'private-database-connection-detail'; END $$;
    CREATE TRIGGER fail_test_write BEFORE INSERT ON leetkob.test_cases
      FOR EACH ROW WHEN (NEW.input = 'synthetic-write-failure') EXECUTE FUNCTION leetkob.fail_test_write();`);
  const http = await openLabHttp(fixture);
  try {
    const input = labHttpBody(fixture);
    input.tests[1].input = "synthetic-write-failure";
    const result = await http.post(input);
    assert.equal(result.response.status, 500);
    assert.equal(result.body.detail, "An unexpected error occurred.");
    assert.equal(result.body.instance, "/");
    assert.ok(
      !JSON.stringify(result.body).includes(
        "private-database-connection-detail",
      ),
    );
    assert.deepEqual(await labCounts(fixture.classId), {
      labs: 0,
      constraints: 0,
      tests: 0,
    });
    assert.equal((await http.post()).response.status, 201);
  } finally {
    await http.close();
    await admin.query(
      "DROP TRIGGER fail_test_write ON leetkob.test_cases; DROP FUNCTION leetkob.fail_test_write();",
    );
  }
});

function creationError(code) {
  return (error) => error instanceof LabCreationError && error.code === code;
}

async function labCounts(classId) {
  const { rows } = await app.query(
    `SELECT (
         SELECT count(*)::int
         FROM leetkob.labs
         WHERE class_id = $1
       ) AS labs,
       (
         SELECT count(*)::int
         FROM leetkob.constraints c
           JOIN leetkob.labs l USING (lab_id)
         WHERE l.class_id = $1
       ) AS constraints,
       (
         SELECT count(*)::int
         FROM leetkob.test_cases t
           JOIN leetkob.labs l USING (lab_id)
         WHERE l.class_id = $1
       ) AS tests`,
    [classId],
  );
  return rows[0];
}

test("createLab commits the complete lab, ordered constraints and private tests", async () => {
  const fixture = await seedClass();
  const input = labInput(fixture);
  const now = "2026-11-21T10:00:00.000Z";
  const result = await createLab(app, input, () => new Date(now));
  assert.match(result.labId, /^lab-[a-z0-9][a-z0-9-]{0,59}$/);
  assert.deepEqual(result, {
    labId: result.labId,
    classId: fixture.classId,
    title: "Sorting lab",
    statement: input.statement,
    opensAt: input.opensAt,
    deadline: input.deadline,
    maxScore: 10,
    constraints: [
      { constraintId: "C1", text: "Do not call `std::sort`.", deduction: 0.29 },
      { constraintId: "C2", text: "Implement merge sort.", deduction: 10 },
    ],
    testCount: 2,
    limits: input.limits,
    createdAt: now,
  });
  assert.deepEqual(await labCounts(fixture.classId), {
    labs: 1,
    constraints: 2,
    tests: 2,
  });
  const stored = await app.query(
    `SELECT created_by
     FROM leetkob.labs
     WHERE lab_id = $1`,
    [result.labId],
  );
  assert.equal(stored.rows[0].created_by, fixture.userId);
  const constraints = await app.query(
    `SELECT
       constraint_id,
       position,
       text,
       deduction_units
     FROM leetkob.constraints
     WHERE lab_id = $1
     ORDER BY
       position`,
    [result.labId],
  );
  assert.deepEqual(constraints.rows, [
    {
      constraint_id: "C1",
      position: 1,
      text: "Do not call `std::sort`.",
      deduction_units: 29,
    },
    {
      constraint_id: "C2",
      position: 2,
      text: "Implement merge sort.",
      deduction_units: 1000,
    },
  ]);
  const tests = await app.query(
    `SELECT
       input,
       expected_output
     FROM leetkob.test_cases
     WHERE lab_id = $1
     ORDER BY
       position`,
    [result.labId],
  );
  assert.deepEqual(
    tests.rows,
    input.tests.map((t) => ({
      input: t.input,
      expected_output: t.expectedOutput,
    })),
  );
});

test("createLab treats SQL-looking text as data and repeated calls as new labs", async () => {
  const fixture = await seedClass();
  const input = labInput(fixture);
  input.title = "'; DROP TABLE leetkob.labs; --";
  input.tests[0].input = "'; DELETE FROM leetkob.users; --\n";
  const first = await createLab(app, input);
  const second = await createLab(app, input);
  assert.notEqual(first.labId, second.labId);
  assert.equal(second.title, input.title);
  const stored = await app.query(
    `SELECT input
     FROM leetkob.test_cases
     WHERE lab_id = $1
       AND position = 1`,
    [first.labId],
  );
  assert.equal(stored.rows[0].input, input.tests[0].input);
  assert.deepEqual(await labCounts(fixture.classId), {
    labs: 2,
    constraints: 4,
    tests: 4,
  });
});

test("createLab rejects a missing class without writing data", async () => {
  const fixture = await seedClass();
  const input = { ...labInput(fixture), classId: "class-missing" };
  await assert.rejects(createLab(app, input), creationError("class-not-found"));
  assert.deepEqual(await labCounts(fixture.classId), {
    labs: 0,
    constraints: 0,
    tests: 0,
  });
});

for (const role of ["student", "admin"]) {
  test(`createLab rejects ${role} even with a class membership`, async () => {
    const fixture = await seedClass();
    await app.query("UPDATE leetkob.users SET role = $1 WHERE user_id = $2", [
      role,
      fixture.userId,
    ]);
    await assert.rejects(
      createLab(app, labInput(fixture)),
      creationError("forbidden"),
    );
    assert.deepEqual(await labCounts(fixture.classId), {
      labs: 0,
      constraints: 0,
      tests: 0,
    });
  });
}

test("createLab rejects another class's TA, revoked membership and missing user", async () => {
  const fixture = await seedClass();
  const other = await seedClass();
  await assert.rejects(
    createLab(app, { ...labInput(fixture), actorId: other.userId }),
    creationError("forbidden"),
  );
  await app.query(
    `DELETE FROM leetkob.class_memberships
     WHERE class_id = $1
       AND user_id = $2`,
    [fixture.classId, fixture.userId],
  );
  await assert.rejects(
    createLab(app, labInput(fixture)),
    creationError("forbidden"),
  );
  await assert.rejects(
    createLab(app, { ...labInput(fixture), actorId: randomUUID() }),
    creationError("forbidden"),
  );
  assert.deepEqual(await labCounts(fixture.classId), {
    labs: 0,
    constraints: 0,
    tests: 0,
  });
});

for (const failure of ["constraint", "test", "fractional deduction"]) {
  test(`createLab rolls back all inserts on ${failure} failure`, async () => {
    const fixture = await seedClass();
    const input = labInput(fixture);
    if (failure === "constraint") input.constraints[1].text = "a".repeat(2001);
    if (failure === "test") input.tests[1].input = "a".repeat(1_048_577);
    if (failure === "fractional deduction")
      input.constraints[1].deduction = 0.001;
    await assert.rejects(
      createLab(app, input),
      failure === "fractional deduction" ? RangeError : { code: "23514" },
    );
    assert.deepEqual(await labCounts(fixture.classId), {
      labs: 0,
      constraints: 0,
      tests: 0,
    });
    // A failed transaction must release its locks/client for a valid retry.
    await createLab(app, labInput(fixture));
    assert.deepEqual(await labCounts(fixture.classId), {
      labs: 1,
      constraints: 2,
      tests: 2,
    });
  });
}

async function waitForBlockedTransaction(blockerPid) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const { rows } = await admin.query(
      `SELECT EXISTS (
         SELECT 1 FROM pg_stat_activity
         WHERE datname = current_database() AND $1::int = ANY(pg_blocking_pids(pid))
       ) AS blocked`,
      [blockerPid],
    );
    if (rows[0].blocked) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail("Creation did not wait for the concurrent authorization change.");
}

for (const change of ["membership", "role", "class"]) {
  test(`createLab waits for concurrent ${change} revocation and rechecks committed state`, async () => {
    const fixture = await seedClass();
    const revoker = await app.connect();
    let pending;
    let transactionOpen = false;
    let outcome;
    try {
      await revoker.query("BEGIN");
      transactionOpen = true;
      if (change === "membership" || change === "class")
        await revoker.query(
          `DELETE FROM leetkob.class_memberships
           WHERE class_id = $1
             AND user_id = $2`,
          [fixture.classId, fixture.userId],
        );
      if (change === "role")
        await revoker.query(
          "UPDATE leetkob.users SET role = 'student' WHERE user_id = $1",
          [fixture.userId],
        );
      if (change === "class")
        await revoker.query("DELETE FROM leetkob.classes WHERE class_id = $1", [
          fixture.classId,
        ]);
      const {
        rows: [{ pid }],
      } = await revoker.query("SELECT pg_backend_pid() AS pid");
      // Capture rejection immediately so it cannot become an unhandled rejection.
      pending = createLab(app, labInput(fixture)).then(
        (result) => ({ result }),
        (error) => ({ error }),
      );
      await waitForBlockedTransaction(pid);
      await revoker.query("COMMIT");
      transactionOpen = false;
      outcome = await pending;
    } finally {
      if (transactionOpen) await revoker.query("ROLLBACK");
      revoker.release();
      if (pending) await pending;
    }
    assert.ok(outcome.error instanceof LabCreationError);
    assert.equal(
      outcome.error.code,
      change === "class" ? "class-not-found" : "forbidden",
    );
    assert.deepEqual(await labCounts(fixture.classId), {
      labs: 0,
      constraints: 0,
      tests: 0,
    });
  });
}

test("committed lab data is read from a fresh connection, with exact test text and order", async () => {
  const fixture = await seedClass();
  const labId = `lab-${randomBytes(12).toString("hex")}`;
  const inputs = [" \n3 1 2\r\n", "", "đầu vào 😀\t"];
  await withTransaction(app, async (client) => {
    const result = await insertLab(client, fixture, labId);
    assert.equal(result.rows[0].cpu_time_seconds, 1);
    assert.equal(result.rows[0].memory_limit_mb, 256);
    await client.query(
      `INSERT INTO
         leetkob.constraints (lab_id, constraint_id, position, text, deduction_units)
       VALUES ($1, 'C1', 1, 'Use recursion.', 29)`,
      [labId],
    );
    // Deliberately insert in reverse order so retrieval must use stored positions.
    for (const position of [3, 2, 1]) {
      await client.query(
        "INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output) VALUES ($1, $2, $3, $4)",
        [labId, position, inputs[position - 1], " \n"],
      );
    }
  });
  const fresh = createDatabasePool(appConnection);
  try {
    const { rows } = await fresh.query(
      `SELECT
         position,
         input,
         expected_output
       FROM leetkob.test_cases
       WHERE lab_id = $1
       ORDER BY
         position`,
      [labId],
    );
    assert.deepEqual(
      rows,
      inputs.map((input, i) => ({
        position: i + 1,
        input,
        expected_output: " \n",
      })),
    );
    const deduction = await fresh.query(
      `SELECT deduction_units
       FROM leetkob.constraints
       WHERE lab_id = $1`,
      [labId],
    );
    assert.equal(deduction.rows[0].deduction_units, 29);
  } finally {
    await fresh.end();
  }
});

test("a test insert failure rolls back the lab and constraints together", async () => {
  const fixture = await seedClass();
  const labId = `lab-${randomBytes(12).toString("hex")}`;
  await assert.rejects(
    withTransaction(app, async (client) => {
      await insertLab(client, fixture, labId);
      await client.query(
        `INSERT INTO
           leetkob.constraints (lab_id, constraint_id, position, text, deduction_units)
         VALUES ($1, 'C1', 1, 'Use recursion.', 300)`,
        [labId],
      );
      for (let i = 0; i < 2; i++)
        await client.query(
          "INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output) VALUES ($1, 1, '', '')",
          [labId],
        );
    }),
    { code: "23505" },
  );
  for (const table of ["labs", "constraints", "test_cases"]) {
    const result = await app.query(
      `SELECT 1
       FROM leetkob.${table}
       WHERE lab_id = $1`,
      [labId],
    );
    assert.equal(result.rowCount, 0, `${table} contains a partial insert`);
  }
  assert.equal((await app.query("SELECT 1 AS healthy")).rows[0].healthy, 1);
});

test("database enforces foreign keys, chronology, bounds and unique positions", async () => {
  const fixture = await seedClass();
  const labId = `lab-${randomBytes(12).toString("hex")}`;
  await withTransaction(app, (client) => insertLab(client, fixture, labId));
  const invalidQueries = [
    [
      "UPDATE leetkob.labs SET class_id = 'class-missing' WHERE lab_id = $1",
      "23503",
    ],
    ["UPDATE leetkob.labs SET deadline = opens_at WHERE lab_id = $1", "23514"],
    ["UPDATE leetkob.labs SET cpu_time_seconds = 6 WHERE lab_id = $1", "23514"],
    [
      "UPDATE leetkob.labs SET memory_limit_mb = 513 WHERE lab_id = $1",
      "23514",
    ],
    ["UPDATE leetkob.labs SET title = '' WHERE lab_id = $1", "23514"],
    [
      "INSERT INTO leetkob.constraints VALUES ($1, 'C1', 1, 'Use recursion.', 1001)",
      "23514",
    ],
    [
      "INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output) VALUES ($1, 101, '', '')",
      "23514",
    ],
  ];
  for (const [query, code] of invalidQueries)
    await assert.rejects(app.query(query, [labId]), { code });
  await assert.rejects(
    app.query(
      "INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output) VALUES ($1, 1, $2, '')",
      [labId, "é".repeat(524_289)],
    ),
    { code: "23514" },
  );
  await app.query(
    "INSERT INTO leetkob.constraints VALUES ($1, 'C1', 1, 'Use recursion.', 0)",
    [labId],
  );
  await assert.rejects(
    app.query(
      "INSERT INTO leetkob.constraints VALUES ($1, 'C2', 1, 'Use recursion.', 1000)",
      [labId],
    ),
    { code: "23505" },
  );
});

async function withMigrationCopy(operation) {
  const directory = await mkdtemp(join(tmpdir(), "leetkob-db-migrations-"));
  const absolute = resolve(directory);
  const tempRoot = resolve(tmpdir()) + sep;
  assert.ok(absolute.startsWith(tempRoot));
  assert.ok(
    absolute.slice(tempRoot.length).startsWith("leetkob-db-migrations-"),
  );
  try {
    for (const name of [
      "001_lab_foundation.sql",
      "002_auth_sessions.sql",
      "003_submissions_queue.sql",
      "004_worker_leases.sql",
      "005_hard_rule_reports.sql",
      "006_semantic_reports.sql",
      "007_ta_review.sql",
      "008_user_locks.sql",
      "009_lab_max_score.sql",
      "010_lab_publish.sql",
      "011_user_profile.sql",
      "012_submission_appeals.sql",
      "013_appeal_decisions.sql",
      "014_submission_trace_context.sql",
      "015_queue_metrics.sql",
    ]) {
      await copyFile(
        new URL(`../../../db/migrations/${name}`, import.meta.url),
        join(directory, name),
      );
    }
    await operation(directory, pathToFileURL(directory + sep));
  } finally {
    await rm(absolute, { recursive: true, force: true });
  }
}

test("failed migration rolls back DDL and history; a repaired new migration can retry", async () => {
  await withMigrationCopy(async (directory, url) => {
    const path = join(directory, "016_transaction_probe.sql");
    await writeFile(
      path,
      "CREATE TABLE leetkob.transaction_probe (id integer); SELECT 1/0;\n",
    );
    await assert.rejects(migrate(admin, url), { code: "22012" });
    assert.equal(
      (
        await admin.query(
          "SELECT to_regclass('leetkob.transaction_probe') AS name",
        )
      ).rows[0].name,
      null,
    );
    assert.equal(
      (
        await admin.query(
          `SELECT 1
           FROM public.schema_migrations
           WHERE name = '016_transaction_probe.sql'`,
        )
      ).rowCount,
      0,
    );
    // This is an unapplied temporary test migration, not a published eval/test.
    await writeFile(
      path,
      "CREATE TABLE leetkob.transaction_probe (id integer);\n",
    );
    assert.deepEqual(await migrate(admin, url), ["016_transaction_probe.sql"]);
    assert.deepEqual(await migrate(admin, url), []);
  });
});

test("migration runner refuses edits to applied migrations", async () => {
  await withMigrationCopy(async (directory, url) => {
    await writeFile(join(directory, "001_lab_foundation.sql"), "SELECT 1;\n");
    await assert.rejects(
      migrate(admin, url),
      /differs from repository history/,
    );
  });
});

const authCredentials = seedAccounts.map((account) => ({
  ...account,
  password: randomBytes(24).toString("base64url"),
}));

async function openRealAuthHttp(
  pool = app,
  clock = () => new Date("2026-11-23T02:00:00.000Z"),
) {
  const auth = createAuthService(createPostgresAuthStore(pool), clock);
  const server = createApp({
    labs: [],
    reviews: [],
    auth,
    authenticate: auth.authenticate,
    labStore: createPostgresLabStore(pool),
    submissionStore: createPostgresSubmissionStore(pool),
    now: clock,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    async request(path, { token, body, method = "GET", headers = {} } = {}) {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10_000),
      });
      const text = await response.text();
      return { response, body: text ? JSON.parse(text) : null };
    },
    async login(email) {
      const account = authCredentials.find((entry) => entry.email === email);
      return this.request("/auth/login", {
        method: "POST",
        body: { email, password: account.password },
      });
    },
    async close() {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    },
  };
}

test("seed creates five real hashed accounts in three classes and reruns without password rotation", async () => {
  assert.deepEqual(await seedTestAccounts(app, authCredentials), {
    users: 5,
    classes: 3,
  });
  const before = await app.query(
    `SELECT
       email,
       role,
       password_hash
     FROM leetkob.users
     WHERE email = ANY ($1::text[])
     ORDER BY
       email`,
    [authCredentials.map((entry) => entry.email)],
  );
  assert.equal(before.rowCount, 5);
  for (const row of before.rows) {
    assert.match(row.password_hash, /^\$2[aby]\$/);
    assert.ok(
      !authCredentials.some((entry) => entry.password === row.password_hash),
    );
  }
  await seedTestAccounts(app, authCredentials);
  const after = await app.query(
    `SELECT
       email,
       role,
       password_hash
     FROM leetkob.users
     WHERE email = ANY ($1::text[])
     ORDER BY
       email`,
    [authCredentials.map((entry) => entry.email)],
  );
  assert.deepEqual(after.rows, before.rows);
  const memberships = await app.query(
    `SELECT
       u.email,
       m.class_id
     FROM leetkob.class_memberships m
       JOIN leetkob.users u USING (user_id)
     WHERE u.email = ANY ($1::text[])
     ORDER BY
       u.email,
       m.class_id`,
    [authCredentials.map((entry) => entry.email)],
  );
  assert.deepEqual(memberships.rows, [
    { email: "student1@leetkob.test", class_id: "class-pa3-a" },
    { email: "student2@leetkob.test", class_id: "class-pa3-a" },
    { email: "ta1@leetkob.test", class_id: "class-pa3-a" },
    { email: "ta1@leetkob.test", class_id: "class-pa3-c" },
    { email: "ta2@leetkob.test", class_id: "class-pa3-b" },
  ]);
  await assert.rejects(
    seedTestAccounts(
      app,
      authCredentials.map((entry, index) =>
        index === 0
          ? { ...entry, password: randomBytes(24).toString("hex") }
          : entry,
      ),
    ),
    /no account was reset/,
  );
  const final = await app.query(
    `SELECT password_hash
     FROM leetkob.users
     WHERE email = 'admin@leetkob.test'`,
  );
  assert.equal(
    final.rows[0].password_hash,
    before.rows.find((row) => row.email === "admin@leetkob.test").password_hash,
  );
});

test("real login permits only the assigned TA to create labs and stores session hashes only", async () => {
  const http = await openRealAuthHttp();
  const body = labHttpBody({ userId: "unused", classId: "unused" });
  try {
    for (const account of authCredentials) {
      const login = await http.login(account.email);
      assert.equal(login.response.status, 200);
      assert.equal(login.body.user.role, account.role);
      const token = login.body.token;
      const stored = await app.query(
        `SELECT token_hash
         FROM leetkob.auth_sessions
         WHERE token_hash = $1`,
        [tokenHash(token)],
      );
      assert.equal(stored.rowCount, 1);
      assert.notEqual(stored.rows[0].token_hash, token);
      const me = await http.request("/auth/me", { token });
      assert.equal(me.response.status, 200);
      if (account.email === "ta1@leetkob.test") {
        assert.deepEqual(me.body.classIds, ["class-pa3-a", "class-pa3-c"]);
        assert.equal(
          (
            await http.request("/classes/class-pa3-c/labs", {
              method: "POST",
              token,
              body,
            })
          ).response.status,
          201,
        );
      }
      if (account.email === "ta2@leetkob.test") {
        assert.deepEqual(me.body.classIds, ["class-pa3-b"]);
        assert.equal(
          (
            await http.request("/classes/class-pa3-c/labs", {
              method: "POST",
              token,
              body,
            })
          ).response.status,
          403,
        );
      }
      assert.equal(Object.hasOwn(me.body, "passwordHash"), false);
      const ownClass =
        account.email === "ta2@leetkob.test" ? "class-pa3-b" : "class-pa3-a";
      const creation = await http.request(`/classes/${ownClass}/labs`, {
        method: "POST",
        body,
        token,
      });
      assert.equal(creation.response.status, account.role === "ta" ? 201 : 403);
      if (account.role === "ta") {
        const otherClass =
          ownClass === "class-pa3-a" ? "class-pa3-b" : "class-pa3-a";
        assert.equal(
          (
            await http.request(`/classes/${otherClass}/labs`, {
              method: "POST",
              body,
              token,
              headers: { "Content-Type": "text/plain" },
            })
          ).response.status,
          403,
        );
      }
      assert.equal(
        (await http.request("/auth/logout", { method: "POST", token })).response
          .status,
        204,
      );
      assert.equal(
        (await http.request("/auth/me", { token })).response.status,
        401,
      );
    }
  } finally {
    await http.close();
  }
});

test("session expiry and revocation persist across API/pool recreation", async () => {
  let now = new Date("2026-11-23T02:00:00.000Z");
  const first = await openRealAuthHttp(app, () => now);
  let token;
  try {
    const login = await first.login("ta1@leetkob.test");
    assert.equal(login.response.status, 200);
    token = login.body.token;
  } finally {
    await first.close();
  }
  const fresh = createDatabasePool(appConnection);
  const second = await openRealAuthHttp(fresh, () => now);
  try {
    assert.equal(
      (await second.request("/auth/me", { token })).response.status,
      200,
    );
    now = new Date(now.getTime() + sessionDurationMs);
    assert.equal(
      (await second.request("/auth/me", { token })).response.status,
      401,
    );
    const login = await second.login("ta1@leetkob.test");
    assert.equal(login.response.status, 200);
    token = login.body.token;
    await second.request("/auth/logout", { method: "POST", token });
  } finally {
    await second.close();
    await fresh.end();
  }
  const third = await openRealAuthHttp(app, () => now);
  try {
    assert.equal(
      (await third.request("/auth/me", { token })).response.status,
      401,
    );
  } finally {
    await third.close();
  }
});

test("active sessions read fresh database role/membership instead of stale login claims", async () => {
  const http = await openRealAuthHttp();
  let userId;
  try {
    const login = await http.login("ta1@leetkob.test");
    assert.equal(login.response.status, 200);
    userId = login.body.user.userId;
    await app.query(
      "UPDATE leetkob.users SET role = 'student' WHERE user_id = $1",
      [userId],
    );
    await app.query(
      "DELETE FROM leetkob.class_memberships WHERE user_id = $1",
      [userId],
    );
    const token = login.body.token;
    const me = await http.request("/auth/me", { token });
    assert.equal(me.body.role, "student");
    assert.deepEqual(me.body.classIds, []);
    assert.equal(
      (
        await http.request("/classes/class-pa3-a/labs", {
          method: "POST",
          token,
          body: labHttpBody({}),
        })
      ).response.status,
      403,
    );
    await http.request("/auth/logout", { method: "POST", token });
  } finally {
    if (userId) {
      await app.query(
        "UPDATE leetkob.users SET role = 'ta' WHERE user_id = $1",
        [userId],
      );
      await app.query(
        `INSERT INTO leetkob.class_memberships (class_id, user_id)
         VALUES
           ('class-pa3-a', $1),
           ('class-pa3-c', $1)
         ON CONFLICT DO NOTHING`,
        [userId],
      );
    }
    await http.close();
  }
});

async function submissionFixture() {
  const classroom = await seedClass();
  const studentId = randomUUID();
  await app.query(
    "INSERT INTO leetkob.users (user_id, email, password_hash, role) VALUES ($1, $2, $3, 'student')",
    [
      studentId,
      `${studentId}@example.test`,
      `unusable:${randomBytes(24).toString("hex")}`,
    ],
  );
  await app.query(
    "INSERT INTO leetkob.class_memberships (class_id, user_id) VALUES ($1, $2)",
    [classroom.classId, studentId],
  );
  const labId = `lab-${randomBytes(12).toString("hex")}`;
  await insertLab(app, classroom, labId);
  return { ...classroom, studentId, labId };
}
function submissionInput(
  fixture,
  receivedAt = new Date("2026-11-23T10:00:00.000Z"),
) {
  return {
    actorId: fixture.studentId,
    labId: fixture.labId,
    language: "cpp17",
    source: "// original\r\nint main() { return 0; }\r\n",
    receivedAt,
  };
}
async function submissionCounts(labId) {
  const result = await app.query(
    `SELECT (
         SELECT count(*)::integer
         FROM leetkob.submissions
         WHERE lab_id = $1
       ) AS submissions,
       (
         SELECT count(*)::integer
         FROM leetkob.judge_jobs j
           JOIN leetkob.submissions s USING (submission_id)
         WHERE s.lab_id = $1
       ) AS jobs`,
    [labId],
  );
  return result.rows[0];
}
test("appeal migration lets the app insert one appeal per submission and deduction", async () => {
  const fixture = await submissionFixture();
  const { submissionId } = await createPostgresSubmissionStore(app).enqueue(
    submissionInput(fixture),
  );
  const insert = (constraintId, explanation) =>
    app.query(
      `INSERT INTO leetkob.submission_appeals (submission_id, constraint_id, explanation)
       VALUES ($1, $2, $3) RETURNING appeal_id, status`,
      [submissionId, constraintId, explanation],
    );

  const {
    rows: [first],
  } = await insert("C1", "Please review deduction C1.");
  assert.equal(first.status, "pending");
  assert.match(first.appeal_id, /^[0-9a-f-]{36}$/);
  await assert.rejects(insert("C1", "Please review it again."), {
    code: "23505",
  });
  assert.equal((await insert("C2", "Please review deduction C2.")).rowCount, 1);
  await assert.rejects(insert("C3", "x".repeat(1001)), { code: "23514" });
});

test("appeal storage enforces student ownership and enrollment, publication and a single insert", async () => {
  const fixture = await submissionFixture();
  const other = await submissionFixture();
  await app.query(
    "INSERT INTO leetkob.class_memberships (class_id, user_id) VALUES ($1, $2)",
    [fixture.classId, other.studentId],
  );
  const { submissionId } = await createPostgresSubmissionStore(app).enqueue(
    submissionInput(fixture),
  );
  const input = {
    submissionId,
    actorId: fixture.studentId,
    constraintId: "C1",
    explanation: "Please check the call on the first line.",
    receivedAt: new Date("2026-11-26T10:00:00.000Z"),
  };
  const store = createPostgresAppealStore(app);
  assert.deepEqual(await store.create({ ...input, actorId: other.studentId }), {
    kind: "not-found",
  });
  assert.deepEqual(await store.create(input), { kind: "conflict" });

  const publishedAt = "2026-11-25T15:00:00.000Z";
  await app.query(
    "UPDATE leetkob.labs SET published_at = $2 WHERE lab_id = $1",
    [fixture.labId, publishedAt],
  );
  await app.query(
    `INSERT INTO leetkob.published_grades (
       lab_id, user_id, submission_id, max_score_units, base_score_units,
       deduction_units, final_score_units, verdict, violations, published_at
     )
     VALUES ($1, $2, $3, 1000, 1000, 300, 700, 'AC', $4::jsonb, $5)`,
    [
      fixture.labId,
      fixture.studentId,
      submissionId,
      JSON.stringify([{ constraintId: "C1" }]),
      publishedAt,
    ],
  );
  assert.deepEqual(await store.create({ ...input, constraintId: "C2" }), {
    kind: "not-found",
  });
  assert.deepEqual(
    await store.create({
      ...input,
      receivedAt: new Date("2026-12-02T15:00:00.000Z"),
    }),
    { kind: "conflict" },
  );

  await app.query(
    `DELETE FROM leetkob.class_memberships
     WHERE class_id = $1
       AND user_id = $2`,
    [fixture.classId, fixture.studentId],
  );
  assert.deepEqual(await store.create(input), { kind: "forbidden" });
  await app.query(
    "INSERT INTO leetkob.class_memberships (class_id, user_id) VALUES ($1, $2)",
    [fixture.classId, fixture.studentId],
  );

  const results = await Promise.all([store.create(input), store.create(input)]);
  assert.deepEqual(results.map(({ kind }) => kind).sort(), [
    "conflict",
    "created",
  ]);
  const saved = results.find(({ kind }) => kind === "created");
  assert.deepEqual(saved.appeal, {
    appealId: saved.appeal.appealId,
    submissionId,
    constraintId: input.constraintId,
    explanation: input.explanation,
    status: "pending",
    createdAt: input.receivedAt.toISOString(),
  });
  const currentGrade = await app.query(
    `SELECT final_score_units
     FROM leetkob.published_grades
     WHERE submission_id = $1`,
    [submissionId],
  );
  assert.equal(currentGrade.rows[0].final_score_units, 700);
});

test("TA decisions serialize grade changes and preserve student appeal history", async () => {
  const fixture = await submissionFixture();
  const outside = await submissionFixture();
  const submissionStore = createPostgresSubmissionStore(app);
  const { submissionId } = await submissionStore.enqueue(
    submissionInput(fixture),
  );
  const publishedAt = "2026-11-25T15:00:00.000Z";
  const violations = [
    { constraintId: "C1", deduction: 3 },
    { constraintId: "C2", deduction: 2 },
    { constraintId: "C3", deduction: 1.25 },
  ];
  await app.query(
    "UPDATE leetkob.labs SET published_at = $2 WHERE lab_id = $1",
    [fixture.labId, publishedAt],
  );
  await app.query(
    `INSERT INTO leetkob.published_grades (
       lab_id, user_id, submission_id, max_score_units, base_score_units,
       deduction_units, final_score_units, verdict, violations, published_at
     )
     VALUES ($1, $2, $3, 1000, 1000, 625, 375, 'AC', $4::jsonb, $5)`,
    [
      fixture.labId,
      fixture.studentId,
      submissionId,
      JSON.stringify(violations),
      publishedAt,
    ],
  );

  const store = createPostgresAppealStore(app);
  const appealInput = {
    submissionId,
    actorId: fixture.studentId,
    explanation: "Please review the deduction.",
    receivedAt: new Date("2026-11-26T10:00:00.000Z"),
  };
  const appeals = [];
  for (const { constraintId } of violations) {
    const result = await store.create({ ...appealInput, constraintId });
    assert.equal(result.kind, "created");
    appeals.push(result.appeal.appealId);
  }
  const reviewId = `review-${randomBytes(16).toString("hex")}`;
  await app.query(
    `INSERT INTO leetkob.review_decisions (
       review_id, submission_id, constraint_id, revision, version, verdict,
       evidence, reason, actor_id
     )
     VALUES ($1, $2, 'C1', repeat('a', 32), 2, 'violation', '[]', 'TA reason', $3)`,
    [reviewId, submissionId, fixture.userId],
  );

  const labInput = { labId: fixture.labId, actorId: fixture.userId };
  const listed = await store.listForLab(labInput);
  assert.equal(listed.kind, "listed");
  assert.deepEqual(
    listed.items.map((item) => item.appealId),
    [...appeals].sort(),
  );
  assert.equal(
    listed.items.find((item) => item.constraintId === "C1").reviewId,
    reviewId,
  );
  assert.equal(listed.nextCursor, null);
  assert.deepEqual(
    (await store.listForLab({ ...labInput, after: listed.items[1].appealId }))
      .items,
    listed.items.slice(2),
  );
  assert.deepEqual(
    await store.listForStudent({ submissionId, actorId: outside.studentId }),
    { kind: "not-found" },
  );

  const decisionInput = {
    ...labInput,
    appealId: appeals[0],
    decision: "accepted",
    reason: "The constraint was satisfied.",
    decidedAt: new Date("2026-12-04T10:00:00.000Z"),
  };
  assert.deepEqual(
    await store.decide({ ...decisionInput, actorId: outside.userId }),
    { kind: "forbidden" },
  );
  assert.deepEqual(
    await store.decide({
      ...decisionInput,
      labId: outside.labId,
      actorId: outside.userId,
    }),
    { kind: "not-found" },
  );
  await assert.rejects(store.decide({ ...decisionInput, reason: "" }), {
    code: "23514",
  });
  const afterRollback = await submissionStore.getOwn(
    submissionId,
    fixture.studentId,
  );
  assert.equal(afterRollback.publishedGrade.finalScore, 3.75);
  assert.equal(
    (await store.listForLab(labInput)).items.find(
      (item) => item.appealId === appeals[0],
    ).status,
    "pending",
  );
  const accepted = await Promise.all([
    store.decide(decisionInput),
    store.decide(decisionInput),
    store.decide({ ...decisionInput, appealId: appeals[2] }),
  ]);
  assert.deepEqual(accepted.map(({ kind }) => kind).sort(), [
    "conflict",
    "decided",
    "decided",
  ]);
  const scores = accepted
    .filter(({ kind }) => kind === "decided")
    .map(({ appeal }) => appeal.decision);
  scores.sort((left, right) => left.previousScore - right.previousScore);
  assert.equal(scores[0].previousScore, 3.75);
  assert.equal(scores[1].previousScore, scores[0].finalScore);
  assert.equal(scores[1].finalScore, 8);

  const rejected = await store.decide({
    ...decisionInput,
    appealId: appeals[1],
    decision: "rejected",
    reason: "The evidence supports the deduction.",
  });
  assert.equal(rejected.kind, "decided");
  assert.deepEqual(rejected.appeal.decision, {
    decidedBy: fixture.userId,
    decidedAt: decisionInput.decidedAt.toISOString(),
    reason: "The evidence supports the deduction.",
    previousScore: 8,
    finalScore: 8,
  });
  const { publishedGrade } = await submissionStore.getOwn(
    submissionId,
    fixture.studentId,
  );
  assert.equal(publishedGrade.finalScore, 8);
  assert.equal(publishedGrade.totalDeduction, 2);
  assert.deepEqual(publishedGrade.violations, [violations[1]]);
  const history = await store.listForStudent({
    submissionId,
    actorId: fixture.studentId,
  });
  assert.equal(history.kind, "listed");
  assert.equal(history.items.length, 3);
  assert.ok(history.items.every((item) => !("reviewId" in item)));
  assert.deepEqual(
    history.items.find((item) => item.appealId === appeals[1]),
    rejected.appeal,
  );
  assert.deepEqual(await store.create({ ...appealInput, constraintId: "C1" }), {
    kind: "conflict",
  });
  await app.query(
    "DELETE FROM leetkob.class_memberships WHERE class_id = $1 AND user_id = $2",
    [fixture.classId, fixture.userId],
  );
  assert.deepEqual(await store.listForLab(labInput), { kind: "forbidden" });
});

test("submission and unique durable job survive API/pool recreation without a worker", async () => {
  const fixture = await submissionFixture();
  const principal = {
    userId: fixture.studentId,
    role: "student",
    classIds: [fixture.classId],
  };
  async function start(pool) {
    const server = createApp({
      labs: [],
      reviews: [],
      authenticate: () => principal,
      submissionStore: createPostgresSubmissionStore(pool),
      now: () => new Date("2026-11-23T10:00:00.000Z"),
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    return {
      base: `http://127.0.0.1:${server.address().port}`,
      close: () =>
        new Promise((resolve) => {
          server.close(resolve);
          server.closeAllConnections();
        }),
    };
  }
  const firstPool = createDatabasePool(appConnection);
  const first = await start(firstPool);
  let receipt;
  try {
    const response = await fetch(
      `${first.base}/labs/${fixture.labId}/submissions`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer synthetic",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          language: "cpp17",
          source: submissionInput(fixture).source,
        }),
      },
    );
    assert.equal(response.status, 202);
    receipt = await response.json();
    assert.equal(receipt.status, "queued");
    assert.deepEqual(Object.keys(receipt).sort(), [
      "labId",
      "language",
      "status",
      "submissionId",
      "submittedAt",
    ]);
  } finally {
    await first.close();
    await firstPool.end();
  }
  const secondPool = createDatabasePool(appConnection);
  const second = await start(secondPool);
  try {
    const response = await fetch(
      `${second.base}/submissions/${receipt.submissionId}`,
      { headers: { Authorization: "Bearer synthetic" } },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), receipt);
    const stored = await app.query(
      `SELECT source
       FROM leetkob.submissions
       WHERE submission_id = $1`,
      [receipt.submissionId],
    );
    assert.equal(stored.rows[0].source, submissionInput(fixture).source);
    assert.deepEqual(await submissionCounts(fixture.labId), {
      submissions: 1,
      jobs: 1,
    });
    await assert.rejects(
      app.query("INSERT INTO leetkob.judge_jobs (submission_id) VALUES ($1)", [
        receipt.submissionId,
      ]),
      { code: "23505" },
    );
  } finally {
    await second.close();
    await secondPool.end();
  }
});
test("job insert failure rolls back submission too", async () => {
  const fixture = await submissionFixture();
  // Deliberately fail the second insert in the isolated disposable test DB.
  await admin.query(
    `CREATE FUNCTION leetkob.reject_test_job()
     RETURNS trigger
     LANGUAGE plpgsql
     AS $$
     BEGIN
       RAISE EXCEPTION 'synthetic queue failure';
     END
     $$`,
  );
  await admin.query(
    `CREATE TRIGGER reject_test_job
     BEFORE INSERT ON leetkob.judge_jobs FOR EACH ROW
     EXECUTE FUNCTION leetkob.reject_test_job ()`,
  );
  try {
    await assert.rejects(
      createPostgresSubmissionStore(app).enqueue(submissionInput(fixture)),
      /synthetic queue failure/,
    );
    assert.deepEqual(await submissionCounts(fixture.labId), {
      submissions: 0,
      jobs: 0,
    });
  } finally {
    await admin.query("DROP TRIGGER reject_test_job ON leetkob.judge_jobs");
    await admin.query("DROP FUNCTION leetkob.reject_test_job()");
  }
});
test("submission window uses server receipt with inclusive opening and exclusive deadline", async () => {
  const fixture = await submissionFixture();
  const store = createPostgresSubmissionStore(app);
  for (const time of [
    "2026-11-21T09:59:59.999Z",
    "2026-11-25T14:00:00.000Z",
    "2026-11-25T14:00:00.001Z",
  ]) {
    await assert.rejects(
      store.enqueue(submissionInput(fixture, new Date(time))),
      { code: "conflict" },
    );
  }
  for (const time of ["2026-11-21T10:00:00.000Z", "2026-11-25T13:59:59.999Z"]) {
    assert.equal(
      (await store.enqueue(submissionInput(fixture, new Date(time)))).status,
      "queued",
    );
  }
  assert.deepEqual(await submissionCounts(fixture.labId), {
    submissions: 2,
    jobs: 2,
  });
});
test("transaction rechecks fresh role and membership after successful preflight", async () => {
  const fixture = await submissionFixture();
  const store = createPostgresSubmissionStore(app);
  const input = submissionInput(fixture);
  await store.assertCanSubmit(fixture.labId, fixture.studentId);
  await app.query("UPDATE leetkob.users SET role = 'ta' WHERE user_id = $1", [
    fixture.studentId,
  ]);
  await assert.rejects(store.enqueue(input), { code: "forbidden" });
  await app.query(
    "UPDATE leetkob.users SET role = 'student' WHERE user_id = $1",
    [fixture.studentId],
  );
  await app.query("DELETE FROM leetkob.class_memberships WHERE user_id = $1", [
    fixture.studentId,
  ]);
  await assert.rejects(store.enqueue(input), { code: "forbidden" });
  assert.deepEqual(await submissionCounts(fixture.labId), {
    submissions: 0,
    jobs: 0,
  });
});
test("receipt access rejects another student and a removed class member", async () => {
  const fixture = await submissionFixture();
  const store = createPostgresSubmissionStore(app);
  const receipt = await store.enqueue(submissionInput(fixture));
  await assert.rejects(store.getOwn(receipt.submissionId, randomUUID()), {
    code: "not-found",
  });
  await app.query("DELETE FROM leetkob.class_memberships WHERE user_id = $1", [
    fixture.studentId,
  ]);
  await assert.rejects(store.getOwn(receipt.submissionId, fixture.studentId), {
    code: "forbidden",
  });
});
test("concurrent resubmissions each have one job and deterministic counted ordering", async () => {
  const fixture = await submissionFixture();
  const store = createPostgresSubmissionStore(app);
  const input = submissionInput(fixture);
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      store.enqueue({ ...input, source: `${input.source}// attempt ${i}\n` }),
    ),
  );
  assert.equal(new Set(results.map((row) => row.submissionId)).size, 12);
  assert.deepEqual(await submissionCounts(fixture.labId), {
    submissions: 12,
    jobs: 12,
  });
  const counted = await app.query(
    `SELECT
       submission_id,
       submission_no
     FROM leetkob.submissions
     WHERE lab_id = $1
       AND student_id = $2
     ORDER BY
       submitted_at DESC,
       submission_no DESC`,
    [fixture.labId, fixture.studentId],
  );
  assert.equal(counted.rowCount, 12);
  assert.ok(
    BigInt(counted.rows[0].submission_no) >
      BigInt(counted.rows[1].submission_no),
  );
  const newest = await store.enqueue({
    ...input,
    receivedAt: new Date(input.receivedAt.getTime() + 1),
  });
  const later = await app.query(
    `SELECT submission_id
     FROM leetkob.submissions
     WHERE lab_id = $1
     ORDER BY
       submitted_at DESC,
       submission_no DESC
     LIMIT 1`,
    [fixture.labId],
  );
  assert.equal(later.rows[0].submission_id, newest.submissionId);
});

test("real TA login creates lab and real student login submits without database edits", async () => {
  const http = await openRealAuthHttp();
  try {
    const ta = await http.login("ta1@leetkob.test");
    const lab = await http.request("/classes/class-pa3-a/labs", {
      method: "POST",
      token: ta.body.token,
      body: labHttpBody({}),
    });
    assert.equal(lab.response.status, 201);
    const student = await http.login("student1@leetkob.test");
    const submitted = await http.request(
      `/labs/${lab.body.labId}/submissions`,
      {
        method: "POST",
        token: student.body.token,
        body: { language: "cpp17", source: "int main() { return 0; }\n" },
      },
    );
    assert.equal(submitted.response.status, 202);
    const read = await http.request(
      `/submissions/${submitted.body.submissionId}`,
      { token: student.body.token },
    );
    assert.deepEqual(read.body, submitted.body);
    const second = await http.login("student2@leetkob.test");
    assert.equal(
      (
        await http.request(`/submissions/${submitted.body.submissionId}`, {
          token: second.body.token,
        })
      ).response.status,
      404,
    );
    assert.deepEqual(await submissionCounts(lab.body.labId), {
      submissions: 1,
      jobs: 1,
    });
  } finally {
    await http.close();
  }
});
for (const change of ["membership", "role", "deadline"]) {
  test(`enqueue waits for concurrent ${change} change and rechecks committed state`, async () => {
    const fixture = await submissionFixture();
    const blocker = await app.connect();
    let pending;
    let open = false;
    try {
      await blocker.query("BEGIN");
      open = true;
      if (change === "membership")
        await blocker.query(
          "DELETE FROM leetkob.class_memberships WHERE user_id = $1",
          [fixture.studentId],
        );
      if (change === "role")
        await blocker.query(
          "UPDATE leetkob.users SET role = 'ta' WHERE user_id = $1",
          [fixture.studentId],
        );
      if (change === "deadline")
        await blocker.query(
          `UPDATE leetkob.labs
           SET
             deadline = '2026-11-22T10:00:00.000Z'
           WHERE lab_id = $1`,
          [fixture.labId],
        );
      const {
        rows: [{ pid }],
      } = await blocker.query("SELECT pg_backend_pid() AS pid");
      pending = createPostgresSubmissionStore(app)
        .enqueue(submissionInput(fixture))
        .then(
          (result) => ({ result }),
          (error) => ({ error }),
        );
      await waitForBlockedTransaction(pid);
      await blocker.query("COMMIT");
      open = false;
      const outcome = await pending;
      assert.equal(
        outcome.error?.code,
        change === "deadline" ? "conflict" : "forbidden",
      );
      assert.deepEqual(await submissionCounts(fixture.labId), {
        submissions: 0,
        jobs: 0,
      });
    } finally {
      if (open) await blocker.query("ROLLBACK");
      blocker.release();
      if (pending) await pending;
    }
  });
}
