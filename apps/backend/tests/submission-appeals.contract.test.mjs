import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.ts";

const submissionId = "sub-0123456789abcdef0123456789abcdef";
const path = "/submissions/" + submissionId + "/appeals";
const studentId = randomUUID();
const otherStudentId = randomUUID();
const publishedAt = new Date("2026-12-23T10:00:00.000Z");
const receivedAt = new Date("2026-12-24T05:00:00.000Z");
const closesAt = new Date("2026-12-30T10:00:00.000Z");
const explanation = "The recursive call on line 12 implements the algorithm.";

async function fixture(t, options = {}) {
  const published =
    options.publishedAt === undefined ? publishedAt : options.publishedAt;
  const now = options.now ?? receivedAt;
  const appeals = new Map();
  const inputs = [];
  const identities = new Map([
    ["student", { userId: studentId, role: "student", classIds: ["class-a"] }],
    [
      "other",
      { userId: otherStudentId, role: "student", classIds: ["class-a"] },
    ],
    ["ta", { userId: studentId, role: "ta", classIds: ["class-a"] }],
  ]);

  // The fake supplies persistence outcomes so these tests can assert the HTTP
  // contract. PostgreSQL tests must prove the corresponding storage guarantees.
  const appealStore = {
    async create(input) {
      inputs.push(input);
      if (input.submissionId !== submissionId || input.actorId !== studentId)
        return { kind: "not-found" };
      if (options.removedMember) return { kind: "forbidden" };
      if (
        !published ||
        input.receivedAt < published ||
        input.receivedAt.getTime() >=
          published.getTime() + 7 * 24 * 60 * 60 * 1000
      )
        return { kind: "conflict" };
      if (appeals.has(input.constraintId)) return { kind: "conflict" };
      if (!["C1", "C2"].includes(input.constraintId))
        return { kind: "not-found" };

      const appeal = {
        appealId: randomUUID(),
        submissionId,
        constraintId: input.constraintId,
        status: "pending",
        explanation: input.explanation,
        createdAt: input.receivedAt.toISOString(),
        actorId: input.actorId,
      };
      appeals.set(input.constraintId, appeal);
      return { kind: "created", appeal };
    },
  };

  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: (token) => identities.get(token),
    appealStore: options.noStore ? undefined : appealStore,
    now: () => new Date(now),
  }).listen(0, "127.0.0.1");
  t.after(
    () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }),
  );
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;

  return {
    appeals,
    inputs,
    async request({
      token = "student",
      target = path,
      method = "POST",
      body = { constraintId: "C2", explanation },
      raw,
      headers = {},
    } = {}) {
      const response = await fetch(base + target, {
        method,
        headers: {
          ...(token ? { Authorization: "Bearer " + token } : {}),
          "Content-Type": "application/json",
          ...headers,
        },
        body: method === "POST" ? (raw ?? JSON.stringify(body)) : undefined,
      });
      return { response, body: await response.json() };
    },
  };
}

function assertProblem(result, status, type) {
  assert.equal(result.response.status, status);
  assert.equal(result.response.headers.get("cache-control"), "no-store");
  assert.match(
    result.response.headers.get("content-type"),
    /application\/problem\+json/,
  );
  assert.equal(result.body.status, status);
  assert.equal(result.body.type, "urn:leetkob:problem:" + type);
}

test("creates a pending appeal for a single published deduction", async (t) => {
  const f = await fixture(t);
  const result = await f.request({
    body: { constraintId: "C2", explanation: "  " + explanation + "  " },
  });
  assert.equal(result.response.status, 201);
  assert.equal(result.response.headers.get("cache-control"), "no-store");
  const stored = f.appeals.get("C2");
  assert.deepEqual(result.body, {
    appealId: stored.appealId,
    submissionId,
    constraintId: "C2",
    explanation,
    status: "pending",
    createdAt: receivedAt.toISOString(),
  });
  assert.deepEqual(f.inputs, [
    {
      submissionId,
      actorId: studentId,
      constraintId: "C2",
      explanation,
      receivedAt,
    },
  ]);
});

test("rejects an appeal before the lab is published", async (t) => {
  const f = await fixture(t, { publishedAt: null });
  assertProblem(await f.request(), 409, "conflict");
  assert.equal(f.appeals.size, 0);
});

test("hides another student's submission even in the same class", async (t) => {
  const f = await fixture(t);
  const crossStudent = await f.request({ token: "other" });
  const missing = await f.request({
    target: "/submissions/sub-ffffffffffffffffffffffffffffffff/appeals",
  });
  assertProblem(crossStudent, 404, "not-found");
  assertProblem(missing, 404, "not-found");
  assert.equal(crossStudent.body.detail, missing.body.detail);
  assert.equal(f.appeals.size, 0);
  assert.equal((await f.request()).response.status, 201);
});

test("rejects a repeated appeal but allows another deduction on the same submission", async (t) => {
  const f = await fixture(t);
  const first = await f.request();
  assert.equal(first.response.status, 201);
  const duplicate = await f.request({
    body: { constraintId: "C2", explanation: "A second explanation." },
  });
  assertProblem(duplicate, 409, "conflict");
  assert.equal(f.appeals.get("C2").explanation, explanation);
  assert.equal(f.appeals.get("C2").appealId, first.body.appealId);
  const second = await f.request({ body: { constraintId: "C1", explanation } });
  assert.equal(second.response.status, 201);
  assert.equal(f.appeals.size, 2);
});

test("does not create two appeals when requests for the same deduction race", async (t) => {
  const f = await fixture(t);
  const responses = await Promise.all([f.request(), f.request()]);
  assert.deepEqual(
    responses.map(({ response }) => response.status).sort(),
    [201, 409],
  );
  assert.equal(f.appeals.size, 1);
});

test("accepts an appeal just before the end of the seven-day window", async (t) => {
  const f = await fixture(t, { now: new Date(closesAt.getTime() - 1) });
  assert.equal((await f.request()).response.status, 201);
});

test("rejects an appeal exactly at the end of the seven-day window", async (t) => {
  const f = await fixture(t, { now: closesAt });
  assertProblem(await f.request(), 409, "conflict");
  assert.equal(f.appeals.size, 0);
});

test("requires a published deduction and current class membership", async (t) => {
  const f = await fixture(t);
  assertProblem(
    await f.request({ body: { constraintId: "C3", explanation } }),
    404,
    "not-found",
  );
  assert.equal(f.appeals.size, 0);
  const removed = await fixture(t, { removedMember: true });
  assertProblem(await removed.request(), 403, "forbidden");
  assert.equal(removed.appeals.size, 0);
});

test("checks the method and student authentication before parsing the body", async (t) => {
  const f = await fixture(t);
  const method = await f.request({ method: "GET", token: null });
  assertProblem(method, 405, "method-not-allowed");
  assert.equal(method.response.headers.get("allow"), "POST");
  for (const token of [null, "invalid-token"]) {
    const unauthenticated = await f.request({ token, raw: "{" });
    assertProblem(unauthenticated, 401, "unauthenticated");
    assert.equal(
      unauthenticated.response.headers.get("www-authenticate"),
      "Bearer",
    );
  }
  assertProblem(await f.request({ token: "ta", raw: "{" }), 403, "forbidden");
  assert.equal(f.inputs.length, 0);
});

test("rejects invalid paths, JSON and payload fields before storage", async (t) => {
  const f = await fixture(t);
  for (const target of [
    path + "?status=accepted",
    "/submissions/invalid/appeals",
  ])
    assertProblem(await f.request({ target }), 400, "invalid-request");
  assertProblem(await f.request({ raw: "{" }), 400, "invalid-request");
  for (const body of [
    null,
    { constraintId: "C0", explanation },
    { constraintId: "C2" },
    { constraintId: "C2", explanation: "  " },
    { constraintId: "C2", explanation: "a".repeat(1001) },
    { constraintId: "C2", explanation: "a\u0000b" },
    { constraintId: "C2", explanation: "\ud800" },
    { constraintId: "C2", explanation, actorId: otherStudentId },
  ])
    assertProblem(await f.request({ body }), 400, "invalid-request");
  assert.equal(f.inputs.length, 0);
});

test("rejects unsupported media and oversized JSON", async (t) => {
  const f = await fixture(t);
  assertProblem(
    await f.request({ headers: { "Content-Type": "text/plain" } }),
    415,
    "unsupported-media-type",
  );
  assertProblem(
    await f.request({
      body: { constraintId: "C2", explanation: "a".repeat(16384) },
    }),
    413,
    "payload-too-large",
  );
  assert.equal(f.inputs.length, 0);
});

test("returns 503 when appeal storage is unavailable", async (t) => {
  const f = await fixture(t, { noStore: true });
  assertProblem(await f.request(), 503, "service-unavailable");
});
