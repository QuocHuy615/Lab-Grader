import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { before, after, test } from "node:test";
import { createDatabasePool } from "../src/db/pool.ts";
import { migrate } from "../src/db/migrate.ts";
import { loadRootEnv } from "../src/config/env.ts";
import { createApp } from "../src/app.ts";
import { createPostgresAdminClassStore } from "../src/modules/classes/admin-class.repository.ts";
import { createPostgresCatalogStore } from "../src/modules/catalog/catalog.repository.ts";

loadRootEnv(true);
const databaseName = `leetkob_test_${randomBytes(12).toString("hex")}`;
const actor = randomUUID(),
  ta = randomUUID(),
  student = randomUUID();
let owner,
  admin,
  app,
  store,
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
    [actor, "admin", "admin@example.test"],
    [ta, "ta", "ta@example.test"],
    [student, "student", "student@example.test"],
  ])
    await app.query(
      "INSERT INTO leetkob.users(user_id,email,password_hash,role) VALUES($1,$2,'unusable:test',$3)",
      [id, email, role],
    );
  for (const id of ["class-a", "class-b"])
    await app.query(
      "INSERT INTO leetkob.classes(class_id,name,created_by) VALUES($1,$1,$2)",
      [id, actor],
    );
  store = createPostgresAdminClassStore(app);
  server = createApp({
    labs: [],
    reviews: [],
    authenticate: (token) =>
      token === "admin"
        ? { role: "admin", userId: actor, classIds: [] }
        : token === "ta"
          ? { role: "ta", userId: ta, classIds: [] }
          : undefined,
    adminClassStore: store,
    catalogStore: createPostgresCatalogStore(app),
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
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
async function get(path, token = "admin") {
  const r = await fetch(base + path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: r.status, body: await r.json() };
}
async function assign(classId = "class-a", email = "ta@example.test") {
  const r = await fetch(`${base}/admin/classes/${classId}/tas`, {
    method: "POST",
    headers: {
      Authorization: "Bearer admin",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
  });
  return { status: r.status, body: await r.json() };
}
async function clear() {
  await app.query("DELETE FROM leetkob.class_memberships WHERE user_id=$1", [
    ta,
  ]);
}

test("admin reads all classes without membership and only declared fields", async () => {
  const r = await get("/admin/classes");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items, [
    { classId: "class-a", name: "class-a", taCount: 0 },
    { classId: "class-b", name: "class-b", taCount: 0 },
  ]);
  assert.equal(r.body.nextCursor, null);
});
test("assignment persists once, retains timestamp and grants TA catalog access", async () => {
  try {
    const first = await assign();
    assert.equal(first.status, 201);
    assert.equal(first.body.ta.userId, ta);
    assert.deepEqual(Object.keys(first.body.ta).sort(), [
      "assignedAt",
      "email",
      "fullName",
      "userCode",
      "userId",
    ]);
    const second = await assign();
    assert.equal(second.status, 200);
    assert.equal(second.body.added, false);
    assert.deepEqual(second.body.ta, first.body.ta);
    const roster = await get("/admin/classes/class-a/tas");
    assert.deepEqual(roster.body.items, [first.body.ta]);
    const classes = await get("/classes", "ta");
    assert.equal(classes.status, 200);
    assert.equal(classes.body.items[0].classId, "class-a");
    assert.equal((await get("/admin/classes")).body.items[0].taCount, 1);
  } finally {
    await clear();
  }
});
test("one TA can be assigned to multiple classes", async () => {
  try {
    assert.equal((await assign()).status, 201);
    assert.equal((await assign("class-b")).status, 201);
    assert.equal((await get("/classes", "ta")).body.items.length, 2);
  } finally {
    await clear();
  }
});
test("simultaneous duplicates create exactly one assignment", async () => {
  try {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => assign()),
    );
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.equal(results.filter((r) => r.status === 200).length, 4);
    assert.equal(new Set(results.map((r) => r.body.ta.assignedAt)).size, 1);
  } finally {
    await clear();
  }
});
test("missing class, missing TA and non-TA account are rejected without writes", async () => {
  for (const args of [
    ["class-missing", "ta@example.test"],
    ["class-a", "missing@example.test"],
    ["class-a", "student@example.test"],
  ])
    assert.equal((await assign(...args)).status, 404);
  assert.equal(
    (await app.query("SELECT 1 FROM leetkob.class_memberships")).rowCount,
    0,
  );
});
test("revoked admin role rejects list and write despite stale authenticated principal", async () => {
  await app.query("UPDATE leetkob.users SET role='student' WHERE user_id=$1", [
    actor,
  ]);
  try {
    assert.equal((await get("/admin/classes")).status, 403);
    assert.equal((await assign()).status, 403);
    await assert.rejects(
      store.assignTa(actor, "class-a", "ta@example.test"),
      (e) => e.code === "forbidden",
    );
  } finally {
    await app.query("UPDATE leetkob.users SET role='admin' WHERE user_id=$1", [
      actor,
    ]);
  }
});
test("target role is rechecked and non-admin actors cannot assign", async () => {
  await app.query("UPDATE leetkob.users SET role='student' WHERE user_id=$1", [
    ta,
  ]);
  try {
    assert.equal((await assign()).status, 404);
  } finally {
    await app.query("UPDATE leetkob.users SET role='ta' WHERE user_id=$1", [
      ta,
    ]);
  }
  await assert.rejects(
    store.assignTa(student, "class-a", "ta@example.test"),
    (e) => e.code === "forbidden",
  );
});
test("failed insert rolls back and leaves connection reusable", async () => {
  await admin.query(
    `CREATE FUNCTION leetkob.fail_admin_assignment()
     RETURNS trigger
     LANGUAGE plpgsql
     AS $$
     BEGIN
       RAISE EXCEPTION 'synthetic failure';
     END
     $$`,
  );
  await admin.query(
    `CREATE TRIGGER fail_assignment
     BEFORE INSERT ON leetkob.class_memberships FOR EACH ROW
     EXECUTE FUNCTION leetkob.fail_admin_assignment ()`,
  );
  try {
    const r = await assign();
    assert.equal(r.status, 500);
    assert(!JSON.stringify(r.body).includes("synthetic failure"));
    assert.equal(
      (await app.query("SELECT 1 FROM leetkob.class_memberships")).rowCount,
      0,
    );
  } finally {
    await admin.query(
      "DROP TRIGGER fail_assignment ON leetkob.class_memberships",
    );
    await admin.query("DROP FUNCTION leetkob.fail_admin_assignment()");
  }
  assert.equal((await get("/admin/classes")).status, 200);
});
test("roster excludes students and supports exclusive email cursor", async () => {
  try {
    await assign();
    await app.query(
      "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-a',$1)",
      [student],
    );
    const roster = await store.listTas(actor, "class-a");
    assert.equal(roster.items.length, 1);
    assert.equal(
      (await store.listTas(actor, "class-a", "ta@example.test")).items.length,
      0,
    );
  } finally {
    await app.query("DELETE FROM leetkob.class_memberships");
  }
});
test("class listing uses bounded exclusive ID pagination", async () => {
  try {
    for (let i = 0; i < 52; i++)
      await app.query(
        "INSERT INTO leetkob.classes(class_id,name,created_by) VALUES($1,$1,$2)",
        ["class-p" + String(i).padStart(3, "0"), actor],
      );
    const first = await store.listClasses(actor);
    assert.equal(first.items.length, 50);
    assert(first.nextCursor);
    const second = await store.listClasses(actor, first.nextCursor);
    assert.equal(second.items.length, 4);
    assert.equal(second.nextCursor, null);
    assert.equal(
      new Set([...first.items, ...second.items].map((c) => c.classId)).size,
      54,
    );
  } finally {
    await app.query(
      "DELETE FROM leetkob.classes WHERE class_id LIKE 'class-p%'",
    );
  }
});

for (const [label, userId, newRole] of [
  ["admin", actor, "student"],
  ["target TA", ta, "student"],
])
  test(`assignment holds the ${label} role lock until commit`, async () => {
    let enter, release;
    const entered = new Promise((resolve) => {
      enter = resolve;
    });
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const wrapped = {
      connect: async () => {
        const client = await app.connect();
        return {
          query: async (...args) => {
            if (
              typeof args[0] === "string" &&
              args[0].startsWith("INSERT INTO leetkob.class_memberships")
            ) {
              enter();
              await gate;
            }
            return client.query(...args);
          },
          release: (discard) => client.release(discard),
        };
      },
    };
    const assignment = createPostgresAdminClassStore(wrapped).assignTa(
      actor,
      "class-a",
      "ta@example.test",
    );
    await entered;
    const editor = await admin.connect();
    try {
      await editor.query("BEGIN");
      await editor.query("SET LOCAL lock_timeout='100ms'");
      await assert.rejects(
        editor.query("UPDATE leetkob.users SET role=$1 WHERE user_id=$2", [
          newRole,
          userId,
        ]),
        (error) => error.code === "55P03",
      );
      await editor.query("ROLLBACK");
    } finally {
      release();
      editor.release();
      await assignment;
      await clear();
    }
  });

test("TA roster pagination returns every TA exactly once", async () => {
  const ids = [];
  try {
    for (let i = 0; i < 51; i++) {
      const id = randomUUID();
      ids.push(id);
      await app.query(
        "INSERT INTO leetkob.users(user_id,email,password_hash,role) VALUES($1,$2,'unusable:test','ta')",
        [id, `paging${String(i).padStart(3, "0")}@example.test`],
      );
      await app.query(
        "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-b',$1)",
        [id],
      );
    }
    const first = await store.listTas(actor, "class-b");
    assert.equal(first.items.length, 50);
    assert(first.nextCursor);
    const second = await store.listTas(actor, "class-b", first.nextCursor);
    assert.equal(second.items.length, 1);
    assert.equal(second.nextCursor, null);
    assert.equal(
      new Set([...first.items, ...second.items].map((t) => t.userId)).size,
      51,
    );
    assert.equal((await get("/admin/classes/class-b")).body.taCount, 51);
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
