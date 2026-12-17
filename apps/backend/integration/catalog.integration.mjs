import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { before, after, test } from "node:test";
import { createDatabasePool } from "../src/db/pool.ts";
import { migrate } from "../src/db/migrate.ts";
import { loadRootEnv } from "../src/config/env.ts";
import { createApp } from "../src/app.ts";
import { createPostgresCatalogStore } from "../src/modules/catalog/catalog.repository.ts";
loadRootEnv(true);
const databaseName = `leetkob_test_${randomBytes(12).toString("hex")}`;
const ta = randomUUID(),
  colleague = randomUUID(),
  student = randomUUID(),
  outsider = randomUUID();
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
test("real catalog lists database memberships and role-specific visible counts", async () => {
  for (const token of ["student", "ta"]) {
    const r = await get("/classes", token);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, {
      items: [
        {
          classId: "class-a",
          name: "class-a",
          studentCount: 1,
          taCount: 2,
          labCount: token === "ta" ? 3 : 2,
        },
      ],
      nextCursor: null,
    });
  }
});
test("class and filtered lab reads deny nonexistent and foreign classes identically", async () => {
  for (const id of ["class-b", "class-missing"])
    for (const path of [`/classes/${id}`, `/labs?classId=${id}`]) {
      const r = await get(path);
      assert.equal(r.status, 404);
    }
});
test("student sees opened and closed labs, never future or foreign labs", async () => {
  const r = await get("/labs");
  assert.equal(r.status, 200);
  assert.deepEqual(
    r.body.items.map((l) => [l.labId, l.availability, l.createdByMe]),
    [
      ["lab-closed", "closed", false],
      ["lab-open", "open", false],
    ],
  );
  for (const id of ["lab-future", "lab-other", "lab-missing"])
    assert.equal((await get(`/labs/${id}`)).status, 404);
});
test("TA sees future class labs and can restrict to their own created labs", async () => {
  assert.equal((await get("/labs", "ta")).body.items.length, 3);
  const r = await get("/labs?classId=class-a&mine=1", "ta");
  assert.deepEqual(
    r.body.items.map((l) => l.labId),
    ["lab-future", "lab-open"],
  );
  assert.ok(r.body.items.every((l) => l.createdByMe));
  assert.equal(
    (await get("/labs/lab-future", "ta")).body.availability,
    "upcoming",
  );
});
test("detail exposes statement, ordered declared deductions and limits, never private tests", async () => {
  const r = await get("/labs/lab-open");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.constraints, [
    { constraintId: "C1", text: "Use merge sort", deduction: 3 },
    { constraintId: "C2", text: "Use recursion", deduction: 2.5 },
  ]);
  assert.equal(r.body.testCount, 1);
  assert.deepEqual(r.body.limits, { cpuTimeSeconds: 1, memoryLimitMb: 256 });
  assert.equal(
    r.body.statement,
    "Untrusted <script>window.pwned=true</script> statement",
  );
  assert.ok(!JSON.stringify(r.body).includes("PRIVATE"));
  assert.deepEqual(
    Object.keys(r.body).sort(),
    [
      "labId",
      "classId",
      "className",
      "title",
      "opensAt",
      "deadline",
      "maxScore",
      "createdBy",
      "creatorCode",
      "creatorName",
      "publishedAt",
      "availability",
      "createdByMe",
      "statement",
      "constraints",
      "testCount",
      "limits",
    ].sort(),
  );
});
test("another TA cannot read class or lab despite forged session classIds", async () => {
  for (const path of [
    "/classes/class-a",
    "/labs/lab-open",
    "/labs?classId=class-a",
  ])
    assert.equal((await get(path, "outsider")).status, 404);
});
test("removed membership is rechecked on every catalog read", async () => {
  await app.query(
    `DELETE FROM leetkob.class_memberships
     WHERE class_id = 'class-a'
       AND user_id = $1`,
    [student],
  );
  try {
    assert.deepEqual((await get("/classes")).body.items, []);
    assert.deepEqual((await get("/labs")).body.items, []);
    assert.equal((await get("/labs/lab-open")).status, 404);
    assert.equal((await get("/classes/class-a")).status, 404);
  } finally {
    await app.query(
      "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-a',$1)",
      [student],
    );
  }
});
test("stale role cannot use the catalog", async () => {
  await app.query("UPDATE leetkob.users SET role='admin' WHERE user_id=$1", [
    student,
  ]);
  try {
    for (const path of [
      "/classes",
      "/labs",
      "/classes/class-a",
      "/labs/lab-open",
    ])
      assert.equal((await get(path)).status, 403);
  } finally {
    await app.query(
      "UPDATE leetkob.users SET role='student' WHERE user_id=$1",
      [student],
    );
  }
});
test("lab pages use stable exclusive cursors without duplicate or missing records", async () => {
  await app.query(
    `INSERT INTO
       leetkob.labs (lab_id, class_id, created_by, title, statement, opens_at, deadline)
     SELECT
       'lab-page-' || lpad(i::text, 3, '0'),
       'class-a',
       $1,
       'Page',
       'Statement',
       '2026-01-01',
       '2027-01-01'
     FROM generate_series(1, 52) i`,
    [ta],
  );
  try {
    const first = await get("/labs?classId=class-a");
    assert.equal(first.body.items.length, 50);
    assert.ok(first.body.nextCursor);
    const second = await get(
      `/labs?classId=class-a&after=${first.body.nextCursor}`,
    );
    assert.equal(second.body.nextCursor, null);
    const ids = [...first.body.items, ...second.body.items].map((l) => l.labId);
    assert.equal(ids.length, 54);
    assert.equal(new Set(ids).size, 54);
    assert.deepEqual(ids, [...ids].sort());
  } finally {
    await app.query("DELETE FROM leetkob.labs WHERE lab_id LIKE 'lab-page-%'");
  }
});
test("class pages remain scoped and exclusive", async () => {
  await app.query(
    `INSERT INTO leetkob.classes (class_id, name, created_by)
     SELECT
       'class-page-' || lpad(i::text, 3, '0'),
       'Page',
       $1
     FROM generate_series(1, 51) i`,
    [ta],
  );
  await app.query(
    `INSERT INTO leetkob.class_memberships (class_id, user_id)
     SELECT
       class_id,
       $1
     FROM leetkob.classes
     WHERE class_id LIKE 'class-page-%'`,
    [student],
  );
  try {
    const first = await get("/classes");
    assert.equal(first.body.items.length, 50);
    const second = await get(`/classes?after=${first.body.nextCursor}`);
    const ids = [...first.body.items, ...second.body.items].map(
      (c) => c.classId,
    );
    assert.equal(ids.length, 52);
    assert.equal(new Set(ids).size, 52);
    assert.equal(second.body.nextCursor, null);
  } finally {
    await app.query(
      `DELETE FROM leetkob.class_memberships
       WHERE class_id LIKE 'class-page-%'`,
    );
    await app.query(
      "DELETE FROM leetkob.classes WHERE class_id LIKE 'class-page-%'",
    );
  }
});
