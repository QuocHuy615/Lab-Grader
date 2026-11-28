import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.ts";

const student = {
  userId: "student-id",
  email: "student@example.test",
  joinedAt: "2026-11-24T01:00:00.000Z",
};
async function call({
  path = "/classes/class-a/students",
  method = "GET",
  token = "ta",
  body,
  raw,
  headers = {},
  available = true,
  denied = false,
  added = true,
} = {}) {
  const calls = [];
  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: (t) =>
      ["ta", "student", "admin", "demo"].includes(t)
        ? {
            role: t === "demo" ? "ta" : t,
            ...(t !== "demo" ? { userId: "actor" } : {}),
            classIds: ["UNTRUSTED"],
          }
        : undefined,
    classStudentStore: available
      ? {
          assertCanManage: async (...args) => {
            calls.push(["authorize", ...args]);
            if (denied) {
              const { ClassStudentError } =
                await import("../src/modules/classes/class-student.types.ts");
              throw new ClassStudentError("forbidden");
            }
          },
          list: async (...args) => {
            calls.push(["list", ...args]);
            return {
              items: [{ ...student, passwordHash: "PRIVATE" }],
              nextCursor: null,
            };
          },
          add: async (...args) => {
            calls.push(["add", ...args]);
            return {
              classId: "class-a",
              student: { ...student, passwordHash: "PRIVATE" },
              added,
            };
          },
        }
      : undefined,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined || raw !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...headers,
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    return {
      status: r.status,
      headers: r.headers,
      body: method === "HEAD" ? undefined : await r.json(),
      calls,
    };
  } finally {
    await new Promise((r) => server.close(r));
  }
}
test("TA lists only public roster fields", async () => {
  const r = await call();
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { items: [student], nextCursor: null });
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(r.calls[1], ["list", "class-a", "actor", undefined]);
});
test("email cursor is decoded once and forwarded", async () => {
  const r = await call({
    path: "/classes/class-a/students?after=student%40example.test",
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.calls[1], [
    "list",
    "class-a",
    "actor",
    "student@example.test",
  ]);
});
for (const [added, status] of [
  [true, 201],
  [false, 200],
])
  test(`add existing account is idempotent: added=${added}`, async () => {
    const r = await call({
      method: "POST",
      body: { email: "  STUDENT@EXAMPLE.TEST  " },
      added,
    });
    assert.equal(r.status, status);
    assert.deepEqual(r.body, { classId: "class-a", student, added });
    assert.deepEqual(r.calls[1], [
      "add",
      "class-a",
      "actor",
      "student@example.test",
    ]);
    assert.equal(r.headers.get("cache-control"), "no-store");
  });
for (const method of ["GET", "POST"])
  for (const token of ["", "unknown", "student", "admin", "demo"])
    test(`${method} roster rejects ${token || "missing"} actor`, async () => {
      const r = await call({
        method,
        token,
        body: method === "POST" ? { email: student.email } : undefined,
      });
      assert.equal(r.status, ["", "unknown"].includes(token) ? 401 : 403);
      assert.equal(r.calls.length, 0);
    });
for (const body of [
  null,
  [],
  {},
  "email",
  { email: 7 },
  { email: "bad" },
  { email: "s@example.test", role: "student" },
  { email: "s\u0000@example.test" },
  { email: "s\ud800@example.test" },
  { email: "x".repeat(255) + "@example.test" },
])
  test("add student rejects invalid body without writes", async () => {
    const r = await call({ method: "POST", body });
    assert.equal(r.status, 400);
    assert.ok(!r.calls.some((c) => c[0] === "add"));
  });
for (const path of [
  "/classes/BAD/students",
  "/classes/class-a/students?x=1",
  "/classes/class-a/students?after=bad",
  "/classes/class-a/students?after=a%40b.test&after=b%40b.test",
])
  test(`invalid roster path/query ${path}`, async () => {
    const r = await call({ path });
    assert.equal(r.status, 400);
    assert.equal(r.calls.length, 0);
  });
test("POST query parameters are rejected", async () => {
  assert.equal(
    (
      await call({
        path: "/classes/class-a/students?after=a%40b.test",
        method: "POST",
        body: { email: student.email },
      })
    ).status,
    400,
  );
});
test("foreign-class denial precedes body parsing and student lookup", async () => {
  const r = await call({
    method: "POST",
    denied: true,
    raw: "malformed",
    headers: { "Content-Type": "text/plain" },
  });
  assert.equal(r.status, 403);
  assert.deepEqual(
    r.calls.map((c) => c[0]),
    ["authorize"],
  );
});
for (const [options, status] of [
  [{ raw: "{bad" }, 400],
  [{ raw: "x".repeat(9000) }, 413],
  [
    {
      body: { email: student.email },
      headers: { "Content-Type": "text/plain" },
    },
    415,
  ],
])
  test("roster validates bounded JSON after authorization", async () => {
    const r = await call({ method: "POST", ...options });
    assert.equal(r.status, status);
    assert.ok(!r.calls.some((c) => c[0] === "add"));
  });
test("roster store unavailable is safe 503", async () =>
  assert.equal((await call({ available: false })).status, 503));
for (const method of ["PUT", "DELETE", "HEAD"])
  test(`${method} roster gives method allowlist`, async () => {
    const r = await call({ method, token: "" });
    assert.equal(r.status, 405);
    assert.equal(r.headers.get("allow"), "GET, POST");
  });
