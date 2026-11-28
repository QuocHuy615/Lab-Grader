import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import { SubmissionError } from "../src/modules/submissions/submission.types.ts";

const actor = randomUUID();
const other = randomUUID();
const now = new Date("2026-11-23T10:00:00.000Z");
const source = "// preserve student comments\r\nint main() { return 0; }\r\n";
const receipts = new Map();
const inputs = [];
const identities = new Map([
  ["student", { userId: actor, role: "student", classIds: ["class-a"] }],
  ["other", { userId: other, role: "student", classIds: [] }],
  ["ta", { userId: actor, role: "ta", classIds: ["class-a"] }],
  ["admin", { userId: actor, role: "admin", classIds: [] }],
  ["no-id", { role: "student", classIds: ["class-a"] }],
]);
const store = {
  async assertCanSubmit(labId, userId) {
    if (labId === "lab-missing") throw new SubmissionError("not-found");
    if (userId !== actor) throw new SubmissionError("forbidden");
    if (labId === "lab-error") throw new Error("PRIVATE_DATABASE_DETAIL");
  },
  async enqueue(input) {
    await this.assertCanSubmit(input.labId, input.actorId);
    if (["lab-closed", "lab-future"].includes(input.labId))
      throw new SubmissionError("conflict");
    // Simulate a role/membership change between preflight and transaction.
    if (input.labId === "lab-revoked") throw new SubmissionError("forbidden");
    inputs.push(input);
    const receipt = {
      submissionId: `sub-${randomUUID().replaceAll("-", "")}`,
      labId: input.labId,
      language: "cpp17",
      status: "queued",
      submittedAt: input.receivedAt.toISOString(),
    };
    receipts.set(receipt.submissionId, receipt);
    return receipt;
  },
  async getOwn(id, userId) {
    if (userId !== actor || !receipts.has(id))
      throw new SubmissionError("not-found");
    return receipts.get(id);
  },
};
let server;
let base;
before(async () => {
  server = createApp({
    labs: [],
    reviews: [],
    submissionStore: store,
    authenticate: async (token) => identities.get(token),
    now: () => now,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  });
});
async function request(path = "/labs/lab-a/submissions", options = {}) {
  const {
    token = "student",
    body = { language: "cpp17", source },
    method = "POST",
    headers = {},
    raw,
  } = options;
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      ...headers,
    },
    body:
      method === "GET" || method === "HEAD"
        ? undefined
        : (raw ?? JSON.stringify(body)),
  });
  return { response, body: method === "HEAD" ? null : await response.json() };
}
function assertProblem(result, status) {
  assert.equal(result.response.status, status);
  assert.equal(result.response.headers.get("cache-control"), "no-store");
  assert.match(
    result.response.headers.get("content-type"),
    /application\/problem\+json/,
  );
  assert.equal(result.body.status, status);
  assert.ok(!JSON.stringify(result.body).includes(source));
  assert.ok(!JSON.stringify(result.body).includes("PRIVATE_DATABASE_DETAIL"));
}
test("student gets a safe queued receipt after enqueue, preserving original source", async () => {
  const result = await request();
  assert.equal(result.response.status, 202);
  assert.equal(
    result.response.headers.get("location"),
    `/submissions/${result.body.submissionId}`,
  );
  assert.equal(result.response.headers.get("cache-control"), "no-store");
  assert.match(result.body.submissionId, /^sub-[a-f0-9]{32}$/);
  assert.deepEqual(Object.keys(result.body).sort(), [
    "labId",
    "language",
    "status",
    "submissionId",
    "submittedAt",
  ]);
  assert.equal(result.body.status, "queued");
  assert.equal(result.body.submittedAt, now.toISOString());
  assert.equal(inputs.at(-1).source, source);
  const read = await request(result.response.headers.get("location"), {
    method: "GET",
  });
  assert.equal(read.response.status, 200);
  assert.deepEqual(read.body, result.body);
  assertProblem(
    await request(result.response.headers.get("location"), {
      method: "GET",
      token: "other",
    }),
    404,
  );
});
test("resubmission creates distinct attempts instead of overwriting source", async () => {
  const first = await request();
  const second = await request();
  assert.notEqual(first.body.submissionId, second.body.submissionId);
});
for (const token of [null, "unknown"])
  test(`rejects unauthenticated ${token}`, async () => {
    const result = await request(undefined, { token });
    assertProblem(result, 401);
    assert.equal(result.response.headers.get("www-authenticate"), "Bearer");
  });
for (const token of ["ta", "admin", "other", "no-id"])
  test(`rejects unauthorized ${token} before parsing body`, async () => {
    assertProblem(
      await request(undefined, {
        token,
        raw: "not JSON",
        headers: { "Content-Type": "text/plain" },
      }),
      403,
    );
  });
for (const path of [
  "/labs/lab-missing/submissions",
  "/labs/lab-error/submissions",
  "/labs/lab-revoked/submissions",
  "/labs/lab-closed/submissions",
  "/labs/lab-future/submissions",
]) {
  const status = path.includes("missing")
    ? 404
    : path.includes("error")
      ? 500
      : path.includes("revoked")
        ? 403
        : 409;
  test(`resource and transaction policy ${path}`, async () =>
    assertProblem(await request(path), status));
}
for (const body of [
  null,
  [],
  {},
  { language: "python", source },
  { language: "cpp17" },
  { language: "cpp17", source: " " },
  { language: "cpp17", source: 3 },
  { language: "cpp17", source: "x\0" },
  { language: "cpp17", source: "\ud800" },
  { language: "cpp17", source: "界".repeat(21846) },
  { language: "cpp17", source, userId: other },
  { language: "cpp17", source, status: "completed" },
]) {
  test(`rejects invalid payload ${JSON.stringify(body).slice(0, 75)}`, async () => {
    const count = inputs.length;
    assertProblem(await request(undefined, { body }), 400);
    assert.equal(inputs.length, count);
  });
}
test("accepts the exact 64 KiB UTF-8 source boundary", async () => {
  const result = await request(undefined, {
    body: { language: "cpp17", source: "x".repeat(65536) },
  });
  assert.equal(result.response.status, 202);
});
test("JSON escaping does not reduce the source limit", async () => {
  assert.equal(
    (
      await request(undefined, {
        body: { language: "cpp17", source: "\t".repeat(65535) + "x" },
      })
    ).response.status,
    202,
  );
});
test("rejects malformed JSON and invalid media", async () => {
  assertProblem(await request(undefined, { raw: "{" }), 400);
  for (const headers of [
    { "Content-Type": "text/plain" },
    { "Content-Type": "application/json; charset=latin1" },
    { "Content-Encoding": "gzip" },
  ])
    assertProblem(await request(undefined, { headers }), 415);
});
test("rejects oversized transport before enqueue", async () => {
  const count = inputs.length;
  assertProblem(
    await request(undefined, {
      raw: JSON.stringify({ source: "x".repeat(524288) }),
    }),
    413,
  );
  assert.equal(inputs.length, count);
});
for (const path of [
  "/labs/LAB-a/submissions",
  "/labs/lab-a/submissions?role=student",
  "/submissions/sub-invalid",
])
  test(`invalid path/query ${path}`, async () => {
    assertProblem(
      await request(path, {
        method: path.startsWith("/submissions/") ? "GET" : "POST",
      }),
      400,
    );
  });
test("student receipts enforce authentication, methods and missing IDs", async () => {
  const path = `/submissions/sub-${"f".repeat(32)}`;
  assertProblem(await request(path, { method: "GET" }), 404);
  assertProblem(await request(path, { method: "GET", token: null }), 401);
  assertProblem(await request(path, { method: "GET", token: "ta" }), 403);
  for (const [url, method, allow] of [
    ["/labs/lab-a/submissions", "GET", "POST"],
    [path, "POST", "GET"],
    [path, "HEAD", "GET"],
  ]) {
    const result = await request(url, { method });
    assert.equal(result.response.status, 405);
    assert.equal(result.response.headers.get("allow"), allow);
  }
});
test("missing persistence fails closed with 503", async () => {
  const isolated = createApp({
    labs: [],
    reviews: [],
    authenticate: () => identities.get("student"),
  }).listen(0, "127.0.0.1");
  await once(isolated, "listening");
  try {
    const response = await fetch(
      `http://127.0.0.1:${isolated.address().port}/labs/lab-a/submissions`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer student",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ language: "cpp17", source }),
      },
    );
    assert.equal(response.status, 503);
  } finally {
    await new Promise((resolve) => {
      isolated.close(resolve);
      isolated.closeAllConnections();
    });
  }
});
