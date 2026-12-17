import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { before, after, test } from "node:test";
import { createDatabasePool } from "../src/db/pool.ts";
import { migrate } from "../src/db/migrate.ts";
import { loadRootEnv } from "../src/config/env.ts";
import { createApp } from "../src/app.ts";
import { createPostgresCatalogStore } from "../src/modules/catalog/catalog.repository.ts";
import { createPostgresClassStudentStore } from "../src/modules/classes/class-student.repository.ts";
loadRootEnv(true);
const databaseName = `leetkob_test_${randomBytes(12).toString("hex")}`;
const ta = randomUUID(),
  colleague = randomUUID(),
  student = randomUUID(),
  outsider = randomUUID();
const candidate = randomUUID();
const now = new Date("2026-11-24T00:00:00.000Z");
let owner,
  admin,
  app,
  server,
  base,
  created = false;
function local(value) {
  assert.ok(value, "Configure local integration database first.");
  const u = new URL(value);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(u.hostname));
  assert.ok(["postgres:", "postgresql:"].includes(u.protocol));
  return u;
}
before(async () => {
  const ownerUrl = local(
      process.env.DATABASE_TEST_ADMIN_URL ?? process.env.DATABASE_ADMIN_URL,
    ),
    appUrl = local(process.env.DATABASE_TEST_URL ?? process.env.DATABASE_URL);
  assert.equal(ownerUrl.host, appUrl.host);
  assert.match(databaseName, /^leetkob_test_[a-f0-9]{24}$/);
  owner = createDatabasePool(ownerUrl.toString());
  await owner.query(`CREATE DATABASE "${databaseName}"`);
  created = true;
  ownerUrl.pathname = appUrl.pathname = `/${databaseName}`;
  admin = createDatabasePool(ownerUrl.toString());
  app = createDatabasePool(appUrl.toString());
  await migrate(admin);
  for (const [id, role] of [
    [ta, "ta"],
    [colleague, "ta"],
    [student, "student"],
    [outsider, "ta"],
    [candidate, "student"],
  ])
    await app.query(
      "INSERT INTO leetkob.users(user_id,email,password_hash,role) VALUES($1,$2,'unusable:test',$3)",
      [id, `${id}@example.test`, role],
    );
  for (const id of ["class-a", "class-b"])
    await app.query(
      "INSERT INTO leetkob.classes(class_id,name,created_by) VALUES($1,$1,$2)",
      [id, ta],
    );
  for (const [cls, id] of [
    ["class-a", ta],
    ["class-a", colleague],
    ["class-a", student],
    ["class-b", outsider],
  ])
    await app.query(
      "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES($1,$2)",
      [cls, id],
    );
  for (const [id, cls, creator, open, deadline] of [
    ["lab-open", "class-a", ta, "2026-11-24", "2026-11-25"],
    ["lab-closed", "class-a", colleague, "2026-01-01", "2026-11-24"],
    ["lab-future", "class-a", ta, "2027-01-01", "2027-02-01"],
    ["lab-other", "class-b", outsider, "2026-01-01", "2027-01-01"],
  ]) {
    await app.query(
      `INSERT INTO
         leetkob.labs (lab_id, class_id, created_by, title, statement, opens_at, deadline)
       VALUES ($1, $2, $3, $1, $4, $5, $6)`,
      [
        id,
        cls,
        creator,
        "Untrusted <script>window.pwned=true</script> statement",
        open,
        deadline,
      ],
    );
    await app.query(
      `INSERT INTO
         leetkob.constraints (lab_id, constraint_id, position, text, deduction_units)
       VALUES
         ($1, 'C2', 2, 'Use recursion', 250),
         ($1, 'C1', 1, 'Use merge sort', 300)`,
      [id],
    );
    await app.query(
      `INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output)
       VALUES ($1, 1, 'PRIVATE_INPUT', 'PRIVATE_OUTPUT')`,
      [id],
    );
  }
  const identities = {
    ta: { userId: ta, role: "ta", classIds: ["class-b"] },
    student: { userId: student, role: "student", classIds: ["class-b"] },
    outsider: { userId: outsider, role: "ta", classIds: ["class-a"] },
  };
  server = createApp({
    labs: [],
    reviews: [],
    authenticate: (t) => identities[t],
    catalogStore: createPostgresCatalogStore(app),
    classStudentStore: createPostgresClassStudentStore(app),
    now: () => now,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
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
async function get(path, token = "student") {
  const r = await fetch(base + path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: r.status, body: await r.json() };
}

async function add(email, token = "ta", classId = "class-a") {
  const r = await fetch(`${base}/classes/${classId}/students`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
  });
  return { status: r.status, body: await r.json() };
}
async function removeCandidate() {
  await app.query("DELETE FROM leetkob.class_memberships WHERE user_id=$1", [
    candidate,
  ]);
}
test("TA sees only current student accounts and only whitelisted identity fields", async () => {
  const r = await get("/classes/class-a/students", "ta");
  assert.equal(r.status, 200);
  assert.deepEqual(
    r.body.items.map((x) => x.email),
    [`${student}@example.test`],
  );
  assert.deepEqual(Object.keys(r.body.items[0]).sort(), [
    "email",
    "fullName",
    "joinedAt",
    "userCode",
    "userId",
  ]);
  assert.equal(r.body.nextCursor, null);
});
test("HTTP enrollment persists once and duplicate requests keep original joinedAt", async () => {
  try {
    const a = await add(`  ${candidate}@EXAMPLE.TEST  `);
    assert.equal(a.status, 201);
    assert.equal(a.body.added, true);
    assert.equal(a.body.student.userId, candidate);
    const b = await add(`${candidate}@example.test`);
    assert.equal(b.status, 200);
    assert.equal(b.body.added, false);
    assert.equal(a.body.student.joinedAt, b.body.student.joinedAt);
    const count = await app.query(
      `SELECT count(*)::int n
       FROM leetkob.class_memberships
       WHERE class_id = 'class-a'
         AND user_id = $1`,
      [candidate],
    );
    assert.equal(count.rows[0].n, 1);
    const own = { userId: candidate, role: "student", now };
    assert.equal(
      (await createPostgresCatalogStore(app).getClass(own, "class-a")).classId,
      "class-a",
    );
    assert.equal(
      (await createPostgresCatalogStore(app).getLab(own, "lab-open")).labId,
      "lab-open",
    );
    assert.equal((await get("/classes/class-a", "ta")).body.studentCount, 2);
  } finally {
    await removeCandidate();
  }
});
test("unknown accounts, TAs and changed student roles are not enrolled", async () => {
  for (const email of ["missing@example.test", `${ta}@example.test`])
    assert.equal((await add(email)).status, 404);
  await app.query("UPDATE leetkob.users SET role='admin' WHERE user_id=$1", [
    candidate,
  ]);
  try {
    assert.equal((await add(`${candidate}@example.test`)).status, 404);
  } finally {
    await app.query(
      "UPDATE leetkob.users SET role='student' WHERE user_id=$1",
      [candidate],
    );
  }
  assert.equal(
    (
      await app.query(
        `SELECT 1
         FROM leetkob.class_memberships
         WHERE user_id = $1`,
        [candidate],
      )
    ).rowCount,
    0,
  );
});
test("foreign TA is denied before account existence is considered", async () => {
  for (const email of [`${candidate}@example.test`, "missing@example.test"]) {
    assert.equal((await add(email, "outsider")).status, 403);
  }
  assert.equal(
    (await get("/classes/class-a/students", "outsider")).status,
    403,
  );
  for (const method of ["GET", "POST"]) {
    const r =
      method === "GET"
        ? await get("/classes/class-a/students")
        : await add(`${candidate}@example.test`, "student");
    assert.equal(r.status, 403);
  }
});
test("removed TA membership and changed TA role are checked again by repository", async () => {
  const store = createPostgresClassStudentStore(app);
  await app.query(
    `DELETE FROM leetkob.class_memberships
     WHERE class_id = 'class-a'
       AND user_id = $1`,
    [ta],
  );
  try {
    await assert.rejects(
      store.add("class-a", ta, `${candidate}@example.test`),
      (e) => e.code === "forbidden",
    );
    await assert.rejects(
      store.list("class-a", ta),
      (e) => e.code === "forbidden",
    );
  } finally {
    await app.query(
      "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-a',$1)",
      [ta],
    );
  }
  await app.query("UPDATE leetkob.users SET role='student' WHERE user_id=$1", [
    ta,
  ]);
  try {
    assert.equal((await add(`${candidate}@example.test`)).status, 403);
    assert.equal((await get("/classes/class-a/students", "ta")).status, 403);
  } finally {
    await app.query("UPDATE leetkob.users SET role='ta' WHERE user_id=$1", [
      ta,
    ]);
  }
});
test("missing class and SQL-looking email cannot write data", async () => {
  assert.equal(
    (await add(`${candidate}@example.test`, "ta", "class-missing")).status,
    404,
  );
  assert.equal((await add("x'--@example.test")).status, 404);
  assert.equal(
    (await app.query("SELECT count(*)::int n FROM leetkob.classes")).rows[0].n,
    2,
  );
});
test("concurrent adds produce exactly one membership and one added=true response", async () => {
  try {
    const results = await Promise.all(
      Array.from({ length: 6 }, () => add(`${candidate}@example.test`)),
    );
    assert.equal(
      results.filter((r) => r.status === 201 && r.body.added).length,
      1,
    );
    assert.equal(
      results.filter((r) => r.status === 200 && !r.body.added).length,
      5,
    );
    assert.equal(new Set(results.map((r) => r.body.student.joinedAt)).size, 1);
  } finally {
    await removeCandidate();
  }
});
test("authorization cannot be revoked while enrollment commits", async () => {
  const blocker = await app.connect();
  let pending;
  try {
    await blocker.query("BEGIN");
    await blocker.query(
      `DELETE FROM leetkob.class_memberships
       WHERE class_id = 'class-a'
         AND user_id = $1`,
      [ta],
    );
    pending = createPostgresClassStudentStore(app).add(
      "class-a",
      ta,
      `${candidate}@example.test`,
    );
    await blocker.query("COMMIT");
    await assert.rejects(pending, (e) => e.code === "forbidden");
    assert.equal(
      (
        await app.query(
          `SELECT 1
           FROM leetkob.class_memberships
           WHERE user_id = $1`,
          [candidate],
        )
      ).rowCount,
      0,
    );
  } finally {
    await blocker.query("ROLLBACK");
    blocker.release();
    await app.query(
      `INSERT INTO leetkob.class_memberships (class_id, user_id)
       VALUES ('class-a', $1)
       ON CONFLICT DO NOTHING`,
      [ta],
    );
  }
});
test("roster email cursors page without exposing TAs or duplicating students", async () => {
  const ids = [];
  for (let i = 0; i < 52; i++) {
    const id = randomUUID();
    ids.push(id);
    await app.query(
      "INSERT INTO leetkob.users(user_id,email,password_hash,role) VALUES($1,$2,'unusable:test','student')",
      [id, `page-${String(i).padStart(3, "0")}@example.test`],
    );
    await app.query(
      "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-a',$1)",
      [id],
    );
  }
  try {
    const first = await get("/classes/class-a/students", "ta");
    assert.equal(first.body.items.length, 50);
    const second = await get(
      `/classes/class-a/students?after=${encodeURIComponent(first.body.nextCursor)}`,
      "ta",
    );
    assert.equal(second.body.nextCursor, null);
    const emails = [...first.body.items, ...second.body.items].map(
      (x) => x.email,
    );
    assert.equal(emails.length, 53);
    assert.equal(new Set(emails).size, 53);
    assert.deepEqual(emails, [...emails].sort());
  } finally {
    await app.query(
      `DELETE FROM leetkob.class_memberships
       WHERE user_id = ANY ($1::uuid[])`,
      [ids],
    );
    await app.query("DELETE FROM leetkob.users WHERE user_id=ANY($1::uuid[])", [
      ids,
    ]);
  }
});

async function blockedBy(pid) {
  const until = Date.now() + 5000;
  while (Date.now() < until) {
    const r = await admin.query(
      `SELECT pid
       FROM pg_stat_activity
       WHERE datname = current_database()
         AND $1::int = ANY (pg_blocking_pids(pid))`,
      [pid],
    );
    if (r.rowCount) return r.rows[0].pid;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail("Expected transaction did not block.");
}
test("TA membership lock delays revocation until authorized enrollment commits", async () => {
  const target = await app.connect(),
    revoker = await app.connect();
  let adding, revoking;
  try {
    await target.query("BEGIN");
    const pid = (await target.query("SELECT pg_backend_pid() pid")).rows[0].pid;
    await target.query(
      `SELECT user_id
       FROM leetkob.users
       WHERE user_id = $1
       FOR UPDATE`,
      [candidate],
    );
    adding = createPostgresClassStudentStore(app).add(
      "class-a",
      ta,
      `${candidate}@example.test`,
    );
    const addPid = await blockedBy(pid);
    await revoker.query("BEGIN");
    revoking = revoker.query(
      `DELETE FROM leetkob.class_memberships
       WHERE class_id = 'class-a'
         AND user_id = $1`,
      [ta],
    );
    await blockedBy(addPid);
    await target.query("ROLLBACK");
    assert.equal((await adding).added, true);
    await revoking;
    await revoker.query("COMMIT");
    await assert.rejects(
      createPostgresClassStudentStore(app).list("class-a", ta),
      (e) => e.code === "forbidden",
    );
  } finally {
    await target.query("ROLLBACK");
    if (adding) await adding.catch(() => {});
    if (revoking) await revoking.catch(() => {});
    await revoker.query("ROLLBACK");
    target.release();
    revoker.release();
    await app.query(
      `INSERT INTO leetkob.class_memberships (class_id, user_id)
       VALUES ('class-a', $1)
       ON CONFLICT DO NOTHING`,
      [ta],
    );
    await removeCandidate();
  }
});
test("target role changes committed before enrollment lookup are observed", async () => {
  const target = await app.connect();
  try {
    await target.query("BEGIN");
    const pid = (await target.query("SELECT pg_backend_pid() pid")).rows[0].pid;
    await target.query(
      "UPDATE leetkob.users SET role='admin' WHERE user_id=$1",
      [candidate],
    );
    const rejected = assert.rejects(
      createPostgresClassStudentStore(app).add(
        "class-a",
        ta,
        `${candidate}@example.test`,
      ),
      (e) => e.code === "student-not-found",
    );
    await blockedBy(pid);
    await target.query("COMMIT");
    await rejected;
    assert.equal(
      (
        await app.query(
          `SELECT 1
           FROM leetkob.class_memberships
           WHERE user_id = $1`,
          [candidate],
        )
      ).rowCount,
      0,
    );
  } finally {
    await target.query("ROLLBACK");
    target.release();
    await app.query(
      "UPDATE leetkob.users SET role='student' WHERE user_id=$1",
      [candidate],
    );
  }
});
test("failed membership insert rolls back and releases locks for a valid retry", async () => {
  assert.match(candidate, /^[a-f0-9-]{36}$/);
  await admin.query(
    `CREATE FUNCTION leetkob.reject_test_enrollment()
     RETURNS trigger
     LANGUAGE plpgsql
     AS $$
     BEGIN
       IF NEW.user_id = '${candidate}'::uuid THEN
         RAISE EXCEPTION 'synthetic insert failure';
       END IF;
       RETURN NEW;
     END;
     $$`,
  );
  await admin.query(
    `CREATE TRIGGER reject_test_enrollment
     BEFORE INSERT ON leetkob.class_memberships FOR EACH ROW
     EXECUTE FUNCTION leetkob.reject_test_enrollment ()`,
  );
  try {
    const r = await add(`${candidate}@example.test`);
    assert.equal(r.status, 500);
    assert.equal(r.body.detail, "An unexpected error occurred.");
    assert.equal(
      (
        await app.query(
          `SELECT 1
           FROM leetkob.class_memberships
           WHERE user_id = $1`,
          [candidate],
        )
      ).rowCount,
      0,
    );
  } finally {
    await admin.query(
      "DROP TRIGGER reject_test_enrollment ON leetkob.class_memberships",
    );
    await admin.query("DROP FUNCTION leetkob.reject_test_enrollment()");
  }
  try {
    assert.equal((await add(`${candidate}@example.test`)).status, 201);
  } finally {
    await removeCandidate();
  }
});
