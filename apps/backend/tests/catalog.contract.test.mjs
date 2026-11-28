import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { request as httpRequest } from "node:http";
import { createApp } from "../src/app.ts";

const classroom = {
  classId: "class-a",
  name: "Algorithms",
  studentCount: 2,
  taCount: 1,
  labCount: 1,
};
const summary = {
  labId: "lab-a",
  classId: "class-a",
  className: "Algorithms",
  title: "Merge sort",
  opensAt: "2026-01-01T00:00:00.000Z",
  deadline: "2027-01-01T00:00:00.000Z",
  availability: "open",
  createdByMe: false,
};
const detail = {
  ...summary,
  statement: "<script>untrusted</script>",
  constraints: [{ constraintId: "C1", text: "Use merge sort", deduction: 3 }],
  testCount: 1,
  limits: { cpuTimeSeconds: 1, memoryLimitMb: 256 },
};
async function request(
  path,
  { token = "student", method = "GET", store = true } = {},
) {
  const calls = [];
  const app = createApp({
    labs: [],
    reviews: [],
    authenticate: (t) =>
      ["student", "ta", "admin", "demo"].includes(t)
        ? {
            ...(t !== "demo" ? { userId: "actor" } : {}),
            role: t === "demo" ? "ta" : t,
            classIds: ["UNTRUSTED"],
          }
        : undefined,
    catalogStore: store
      ? {
          listClasses: async (...args) => {
            calls.push(args);
            return {
              items: [{ ...classroom, password: "PRIVATE" }],
              nextCursor: null,
            };
          },
          getClass: async (...args) => {
            calls.push(args);
            return { ...classroom, roster: "PRIVATE" };
          },
          listLabs: async (...args) => {
            calls.push(args);
            return {
              items: [{ ...summary, source: "PRIVATE" }],
              nextCursor: "lab-a",
            };
          },
          getLab: async (...args) => {
            calls.push(args);
            return { ...detail, tests: "PRIVATE", semantic_review: "PRIVATE" };
          },
        }
      : undefined,
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    // Preserve a literal trailing '?' that fetch normalizes away.
    const response = await new Promise((resolve, reject) => {
      const req = httpRequest(
        {
          hostname: "127.0.0.1",
          port: server.address().port,
          path,
          method,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
        (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            body += chunk;
          });
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: new Headers(res.headers),
              json: async () => JSON.parse(body),
            }),
          );
        },
      );
      req.on("error", reject);
      req.end();
    });
    return {
      status: response.status,
      body: method === "HEAD" ? undefined : await response.json(),
      headers: response.headers,
      calls,
    };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
for (const [path, expected] of [
  ["/classes", { items: [classroom], nextCursor: null }],
  ["/classes/class-a", classroom],
  ["/labs", { items: [summary], nextCursor: "lab-a" }],
  ["/labs/lab-a", detail],
]) {
  test(`catalog ${path} is authenticated and exposes only declared public fields`, async () => {
    const r = await request(path);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, expected);
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.ok(!JSON.stringify(r.body).includes("PRIVATE"));
    assert.equal(r.calls.length, 1);
    assert.equal(r.calls[0][0].userId, "actor");
  });
  test(`catalog ${path} rejects unauthenticated access`, async () => {
    assert.equal((await request(path, { token: "" })).status, 401);
  });
  test(`catalog ${path} rejects admin and demo-only actors`, async () => {
    for (const token of ["admin", "demo"])
      assert.equal((await request(path, { token })).status, 403);
  });
}
for (const path of [
  "/labs?mine=0",
  "/labs?mine=1",
  "/labs?classId=bad",
  "/labs?classId=class-a&classId=class-b",
  "/labs?after=class-a",
  "/classes?after=lab-a",
  "/classes?unknown=x",
  "/classes?",
  "/labs/lab-a?x=1",
  "/classes/CLASS-a",
])
  test(`catalog rejects invalid input ${path}`, async () => {
    const r = await request(path);
    assert.equal(r.status, 400);
    assert.equal(r.calls.length, 0);
  });
test("TA filters are parsed without trusting requested role/actor", async () => {
  const r = await request("/labs?classId=class-a&mine=1&after=lab-a", {
    token: "ta",
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.calls[0][1], {
    classId: "class-a",
    mine: true,
    after: "lab-a",
  });
});
test("catalog fails safely when persistence is unavailable", async () => {
  assert.equal((await request("/classes", { store: false })).status, 503);
});
for (const method of ["POST", "HEAD", "OPTIONS"])
  test(`catalog ${method} returns 405`, async () => {
    const r = await request("/labs", { method, token: "" });
    assert.equal(r.status, 405);
    assert.equal(r.headers.get("allow"), "GET");
  });
