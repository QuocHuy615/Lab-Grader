import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { test } from "node:test";
import { createApp } from "../src/app.ts";

const ta = {
  userId: "ta-id",
  email: "ta@example.test",
  assignedAt: "2026-11-24T00:00:00.000Z",
};
async function call({
  path = "/admin/classes/class-a/tas",
  method = "GET",
  token = "admin",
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
      ["admin", "ta", "student", "anonymous-admin"].includes(t)
        ? {
            role: t === "anonymous-admin" ? "admin" : t,
            ...(t !== "anonymous-admin" ? { userId: "actor" } : {}),
            classIds: [],
          }
        : undefined,
    adminClassStore: available
      ? {
          getClass: async () => ({
            classId: "class-a",
            name: "Class A",
            taCount: 1,
            passwordHash: "PRIVATE",
          }),
          assertCanManage: async (...args) => {
            calls.push(["authorize", ...args]);
            if (denied) {
              const { AdminClassError } =
                await import("../src/modules/classes/admin-class.types.ts");
              throw new AdminClassError("forbidden");
            }
          },
          listClasses: async (...args) => {
            calls.push(["classes", ...args]);
            return {
              items: [
                {
                  classId: "class-a",
                  name: "Class A",
                  taCount: 1,
                  passwordHash: "PRIVATE",
                },
              ],
              nextCursor: null,
            };
          },
          createClass: async (...args) => {
            calls.push(["createClass", ...args]);
            return {
              classId: args[1].classId,
              name: args[1].name,
              taCount: 0,
              passwordHash: "PRIVATE",
            };
          },
          listTas: async (...args) => {
            calls.push(["tas", ...args]);
            return {
              items: [{ ...ta, passwordHash: "PRIVATE", session: "PRIVATE" }],
              nextCursor: null,
            };
          },
          assignTa: async (...args) => {
            calls.push(["assign", ...args]);
            return {
              classId: "class-a",
              ta: { ...ta, passwordHash: "PRIVATE" },
              added,
            };
          },
        }
      : undefined,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const payload =
      raw ?? (body === undefined ? undefined : JSON.stringify(body));
    // Preserve an explicit empty query; fetch normalizes away the trailing '?'.
    return await new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: "127.0.0.1",
          port: server.address().port,
          path,
          method,
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body !== undefined || raw !== undefined
              ? { "Content-Type": "application/json" }
              : {}),
            ...headers,
            ...(payload !== undefined
              ? { "Content-Length": Buffer.byteLength(payload) }
              : {}),
          },
        },
        (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("error", reject);
          res.on("end", () => {
            try {
              resolve({
                status: res.statusCode,
                headers: new Headers(
                  Object.entries(res.headers).map(([key, value]) => [
                    key,
                    Array.isArray(value) ? value.join(", ") : (value ?? ""),
                  ]),
                ),
                body:
                  method === "HEAD"
                    ? undefined
                    : JSON.parse(Buffer.concat(chunks).toString()),
                calls,
              });
            } catch (error) {
              reject(error);
            }
          });
        },
      );
      req.on("error", reject);
      req.end(payload);
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
test("admin lists all classes through a public projection", async () => {
  const r = await call({ path: "/admin/classes?after=class-a" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    items: [{ classId: "class-a", name: "Class A", taCount: 1 }],
    nextCursor: null,
  });
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(r.calls[1], ["classes", "actor", "class-a"]);
});

test("admin class detail has a public projection and rejects cursors", async () => {
  const detail = await call({ path: "/admin/classes/class-a" });
  assert.equal(detail.status, 200);
  assert.deepEqual(detail.body, {
    classId: "class-a",
    name: "Class A",
    taCount: 1,
  });
  assert.equal(
    (await call({ path: "/admin/classes/class-a?after=x%40example.test" }))
      .status,
    400,
  );
  assert.equal(
    (await call({ path: "/admin/classes/class-a", token: "ta" })).status,
    403,
  );
});
test("admin lists assigned TAs without credentials and forwards normalized email cursor", async () => {
  const r = await call({
    path: "/admin/classes/class-a/tas?after=a%40example.test",
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { items: [ta], nextCursor: null });
  assert.deepEqual(r.calls[1], ["tas", "actor", "class-a", "a@example.test"]);
});
for (const [added, status] of [
  [true, 201],
  [false, 200],
])
  test(`admin assignment duplicate handling: added=${added}`, async () => {
    const r = await call({
      method: "POST",
      body: { email: "  TA@EXAMPLE.TEST  " },
      added,
    });
    assert.equal(r.status, status);
    assert.deepEqual(r.body, { classId: "class-a", ta, added });
    assert.deepEqual(r.calls[1], [
      "assign",
      "actor",
      "class-a",
      "ta@example.test",
    ]);
  });
for (const token of [null, "unknown", "ta", "student", "anonymous-admin"])
  for (const path of ["/admin/classes", "/admin/classes/class-a/tas"])
    test(`admin endpoints deny ${token} on ${path}`, async () => {
      const r = await call({ path, token });
      assert.equal(r.status, !token || token === "unknown" ? 401 : 403);
      assert.equal(r.calls.length, 0);
      assert.equal(r.headers.get("cache-control"), "no-store");
    });
for (const path of [
  "/admin/classes?",
  "/admin/classes?after=invalid",
  "/admin/classes?role=admin",
  "/admin/classes?after=class-a&after=class-b",
  "/admin/classes/invalid/tas",
  "/admin/classes/class-a/tas?",
  "/admin/classes/class-a/tas?after=UPPER%40example.test",
  "/admin/classes/class-a/tas?after=x%40example.test&after=y%40example.test",
])
  test(`admin rejects invalid query/path ${path}`, async () => {
    const r = await call({ path });
    assert.equal(r.status, 400);
    assert.equal(r.calls.length, 0);
  });
for (const body of [
  null,
  [],
  {},
  { email: 1 },
  { email: "invalid" },
  { email: "x\ny@example.test" },
  { email: "x@example.test", role: "ta" },
  { email: "x@example.test", actorId: "admin" },
])
  test(`admin rejects invalid body ${JSON.stringify(body)}`, async () => {
    const r = await call({ method: "POST", body });
    assert.equal(r.status, 400);
    assert(!r.calls.some((x) => x[0] === "assign"));
  });
test("revoked admin is denied before malformed request parsing", async () => {
  const r = await call({ method: "POST", raw: "{invalid", denied: true });
  assert.equal(r.status, 403);
  assert.equal(r.calls.length, 1);
});
test("admin store unavailable returns 503", async () => {
  assert.equal((await call({ available: false })).status, 503);
});

test("admin paths remain strict and malformed encoding returns 400", async () => {
  for (const path of [
    "/admin/classes/",
    "/admin/classes/class-a/tas/",
    "/Admin/classes",
  ])
    assert.equal((await call({ path })).status, 404);
  const invalid = await call({ path: "/admin/classes/%ZZ/tas" });
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.detail, /classId/);
});
for (const [options, status] of [
  [{ method: "POST", raw: "{invalid" }, 400],
  [{ method: "POST", raw: "x".repeat(8193) }, 413],
  [
    { method: "POST", raw: "{}", headers: { "Content-Type": "text/plain" } },
    415,
  ],
  [
    {
      method: "POST",
      body: { email: "x@example.test" },
      path: "/admin/classes/class-a/tas?after=x%40example.test",
    },
    400,
  ],
])
  test(`admin JSON transport validation ${status}`, async () => {
    assert.equal((await call(options)).status, status);
  });
for (const [path, method, allow] of [
  ["/admin/classes", "DELETE", "GET, POST"],
  ["/admin/classes", "HEAD", "GET, POST"],
  ["/admin/classes/class-a", "POST", "GET"],
  ["/admin/classes/class-a/tas", "DELETE", "GET, POST"],
  ["/admin/classes/class-a/tas", "HEAD", "GET, POST"],
])
  test(`admin method guard ${method} ${path}`, async () => {
    const r = await call({ path, method, token: null });
    assert.equal(r.status, 405);
    assert.equal(r.headers.get("allow"), allow);
  });

test("admin creates a class with public projection and validates input", async () => {
  const created = await call({
    path: "/admin/classes",
    method: "POST",
    body: { classId: "class-23clc01", name: "23CLC01 - Web Nâng Cao" },
  });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, {
    classId: "class-23clc01",
    name: "23CLC01 - Web Nâng Cao",
    taCount: 0,
  });

  for (const body of [
    null,
    {},
    { classId: "invalid-id", name: "Test" },
    { classId: "class-valid", name: "   " },
    { classId: "class-valid", name: "Test", extra: 1 },
  ]) {
    const bad = await call({
      path: "/admin/classes",
      method: "POST",
      body,
    });
    assert.equal(bad.status, 400);
  }

  const forbidden = await call({
    path: "/admin/classes",
    method: "POST",
    token: "ta",
    body: { classId: "class-23clc01", name: "Test" },
  });
  assert.equal(forbidden.status, 403);
});
