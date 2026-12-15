import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import { loadRootEnv } from "../src/config/env.ts";
import { migrate } from "../src/db/migrate.ts";
import { createDatabasePool } from "../src/db/pool.ts";
import { createPostgresSubmissionStore } from "../src/modules/submissions/submission.repository.ts";

loadRootEnv(true);
const databaseName = `leetkob_test_${randomBytes(12).toString("hex")}`;
const ta = randomUUID();
const student1 = randomUUID();
const student2 = randomUUID();
let currentNow = new Date("2026-11-23T10:30:00.000Z");

let owner,
  admin,
  app,
  server,
  base,
  created = false;

function local(value) {
  assert.ok(value, "Configure integration database first.");
  const url = new URL(value);
  assert(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
  assert(["postgres:", "postgresql:"].includes(url.protocol));
  return url;
}

const tokens = new Map([
  ["s1", { userId: student1, role: "student", classIds: ["class-a"] }],
  ["s2", { userId: student2, role: "student", classIds: ["class-a"] }],
  ["ta", { userId: ta, role: "ta", classIds: ["class-a"] }],
]);

async function get(path, token = "s1") {
  const response = await fetch(base + path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { response, body: await response.json() };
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
  admin = createDatabasePool(ownerUrl.toString());
  app = createDatabasePool(appUrl.toString());
  await migrate(admin);

  for (const [id, role, email] of [
    [ta, "ta", "ta@example.test"],
    [student1, "student", "s1@example.test"],
    [student2, "student", "s2@example.test"],
  ]) {
    await admin.query(
      "INSERT INTO leetkob.users(user_id, email, password_hash, role) VALUES ($1, $2, 'unusable:test', $3)",
      [id, email, role],
    );
  }
  for (const id of ["class-a", "class-b"]) {
    await admin.query(
      "INSERT INTO leetkob.classes(class_id, name, created_by) VALUES ($1, $2, $3)",
      [id, `Name ${id}`, ta],
    );
  }
  await admin.query(
    `INSERT INTO leetkob.class_memberships (class_id, user_id)
     VALUES
       ('class-a', $1),
       ('class-b', $1),
       ('class-a', $2)`,
    [student1, student2],
  );

  // lab-open: opens 09:00, deadline 12:00 (open at 10:30)
  // lab-closed: opens 08:00, deadline 10:00 (closed at 10:30)
  // lab-future: opens 13:00, deadline 14:00 (future at 10:30)
  // lab-b: in class-b, opens 08:00, deadline 12:00
  for (const [labId, classId, title, opensAt, deadline] of [
    [
      "lab-open",
      "class-a",
      "Open Lab",
      "2026-11-23T09:00:00.000Z",
      "2026-11-23T12:00:00.000Z",
    ],
    [
      "lab-closed",
      "class-a",
      "Closed Lab",
      "2026-11-23T08:00:00.000Z",
      "2026-11-23T10:00:00.000Z",
    ],
    [
      "lab-future",
      "class-a",
      "Future Lab",
      "2026-11-23T13:00:00.000Z",
      "2026-11-23T14:00:00.000Z",
    ],
    [
      "lab-b",
      "class-b",
      "Class B Lab",
      "2026-11-23T08:00:00.000Z",
      "2026-11-23T12:00:00.000Z",
    ],
  ]) {
    await admin.query(
      `INSERT INTO
         leetkob.labs (lab_id, class_id, title, statement, opens_at, deadline, created_by)
       VALUES ($1, $2, $3, 'Solve', $4, $5, $6)`,
      [labId, classId, title, opensAt, deadline, ta],
    );
    await admin.query(
      `INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output)
       VALUES ($1, 1, 'SECRET_IN', 'SECRET_OUT')`,
      [labId],
    );
  }

  server = createApp({
    labs: [],
    reviews: [],
    submissionStore: createPostgresSubmissionStore(app),
    authenticate: async (token) => tokens.get(token),
    now: () => currentNow,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server)
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  await app?.end();
  await admin?.end();
  if (created && owner) await owner.query(`DROP DATABASE "${databaseName}"`);
  await owner?.end();
});

async function seedSubmission({
  labId,
  studentId,
  submittedAt,
  status,
  verdict,
  completedAt,
}) {
  const inserted = await admin.query(
    `INSERT INTO leetkob.submissions(lab_id, student_id, language, source, submitted_at)
     VALUES ($1, $2, 'cpp17', 'int main(){return 0;}', $3)
     RETURNING submission_id`,
    [labId, studentId, submittedAt],
  );
  const subId = inserted.rows[0].submission_id;
  const job = await admin.query(
    `INSERT INTO leetkob.judge_jobs(submission_id, status, created_at)
     VALUES ($1, $2, $3) RETURNING job_id`,
    [subId, status === "running" ? "queued" : status, submittedAt],
  );
  const jobId = job.rows[0].job_id;
  if (status === "running") {
    await admin.query(
      `UPDATE leetkob.judge_jobs
       SET status = 'running', claim_token = gen_random_uuid(), lease_until = now() + interval '30 seconds'
       WHERE job_id = $1`,
      [jobId],
    );
  }
  if (status === "completed") {
    await admin.query(
      `INSERT INTO leetkob.judge_results(job_id, submission_id, verdict, tests, completed_at)
       VALUES ($1, $2, $3, $4::jsonb, $5)`,
      [
        jobId,
        subId,
        verdict,
        verdict === "CE" ? "[]" : JSON.stringify([{ position: 1, verdict }]),
        completedAt ?? submittedAt,
      ],
    );
  }
  return subId;
}

test("submission history respects isolation, counted-attempt rules, equal timestamps, pagination, and privacy", async () => {
  // 1. Seed lab-closed: earlier AC finished LATER, later WA finished EARLIER -> WA must be final counted!
  const closedAc = await seedSubmission({
    labId: "lab-closed",
    studentId: student1,
    submittedAt: "2026-11-23T09:10:00.000Z",
    status: "completed",
    verdict: "AC",
    completedAt: "2026-11-23T09:59:00.000Z",
  });
  const closedWa = await seedSubmission({
    labId: "lab-closed",
    studentId: student1,
    submittedAt: "2026-11-23T09:50:00.000Z",
    status: "completed",
    verdict: "WA",
    completedAt: "2026-11-23T09:51:00.000Z",
  });

  // 2. Seed lab-open: two submissions with IDENTICAL timestamp; second one has higher submission_no -> provisional counted!
  const sameTime = "2026-11-23T10:20:00.000Z";
  const openFirst = await seedSubmission({
    labId: "lab-open",
    studentId: student1,
    submittedAt: sameTime,
    status: "completed",
    verdict: "AC",
  });
  const openSecond = await seedSubmission({
    labId: "lab-open",
    studentId: student1,
    submittedAt: sameTime,
    status: "running",
  });

  // 3. Seed student2's submission in lab-open (must NEVER appear for student1)
  await seedSubmission({
    labId: "lab-open",
    studentId: student2,
    submittedAt: "2026-11-23T10:25:00.000Z",
    status: "completed",
    verdict: "AC",
  });

  // 4. Seed lab-b submission for student1, plus failed status
  const labBSub = await seedSubmission({
    labId: "lab-b",
    studentId: student1,
    submittedAt: "2026-11-23T10:05:00.000Z",
    status: "failed",
  });

  const allRes = await get("/submissions");
  assert.equal(allRes.response.status, 200);
  const items = allRes.body.items;
  assert.equal(items.length, 5);
  assert.deepEqual(
    items.map((i) => i.submissionId),
    [openSecond, openFirst, labBSub, closedWa, closedAc],
  );

  // Equal timestamp tie-break + provisional state
  assert.equal(items[0].submissionId, openSecond);
  assert.equal(items[0].status, "running");
  assert.equal(items[0].verdict, undefined);
  assert.equal(items[0].isCounted, true);
  assert.equal(items[0].countedState, "provisional");
  assert.equal(items[1].isCounted, false);
  assert.equal(items[1].countedState, null);

  // Failed status omits verdict
  assert.equal(items[2].status, "failed");
  assert.equal(items[2].verdict, undefined);

  // Last WA overrides earlier AC after deadline
  assert.equal(items[3].submissionId, closedWa);
  assert.equal(items[3].verdict, "WA");
  assert.equal(items[3].isCounted, true);
  assert.equal(items[3].countedState, "final");
  assert.equal(items[3].labAvailability, "closed");
  assert.equal(items[4].submissionId, closedAc);
  assert.equal(items[4].verdict, "AC");
  assert.equal(items[4].isCounted, false);

  // Privacy: no secret test inputs/outputs or source code
  const serialized = JSON.stringify(allRes.body);
  assert.equal(serialized.includes("SECRET_IN"), false);
  assert.equal(serialized.includes("SECRET_OUT"), false);
  assert.equal(serialized.includes("int main()"), false);

  // Filter by labId
  const closedOnly = await get("/submissions?labId=lab-closed");
  assert.equal(closedOnly.response.status, 200);
  assert.equal(closedOnly.body.items.length, 2);

  // Future or nonexistent lab filter returns 404
  assert.equal(
    (await get("/submissions?labId=lab-future")).response.status,
    404,
  );
  assert.equal(
    (await get("/submissions?labId=lab-missing")).response.status,
    404,
  );

  // Remove student1 from class-b -> lab-b submission disappears and ?labId=lab-b returns 404
  await admin.query(
    `DELETE FROM leetkob.class_memberships
     WHERE class_id = 'class-b'
       AND user_id = $1`,
    [student1],
  );
  assert.equal((await get("/submissions?labId=lab-b")).response.status, 404);
  const afterRemoval = await get("/submissions");
  assert.equal(
    afterRemoval.body.items.some((i) => i.labId === "lab-b"),
    false,
  );

  // Pagination >20 items
  for (let i = 0; i < 19; i++) {
    await seedSubmission({
      labId: "lab-open",
      studentId: student1,
      submittedAt: new Date(Date.UTC(2026, 10, 23, 9, 10 + i, 0)).toISOString(),
      status: "queued",
    });
  }
  const p1 = await get("/submissions");
  assert.equal(p1.response.status, 200);
  assert.equal(p1.body.items.length, 20);
  assert.ok(p1.body.nextCursor);
  const p2 = await get(`/submissions?after=${p1.body.nextCursor}`);
  assert.equal(p2.response.status, 200);
  assert.equal(p2.body.items.length, 3);
  assert.equal(p2.body.nextCursor, null);

  // Role change in DB -> 403
  await admin.query("UPDATE leetkob.users SET role = 'ta' WHERE user_id = $1", [
    student1,
  ]);
  assert.equal((await get("/submissions")).response.status, 403);
});
