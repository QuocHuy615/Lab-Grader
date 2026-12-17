import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.ts";

const labId = "lab-appeals";
const appealId = randomUUID();
const reviewId = "review-0123456789abcdef0123456789abcdef";
const submissionId = "sub-0123456789abcdef0123456789abcdef";
const listPath = `/labs/${labId}/appeals`;
const decisionPath = `${listPath}/${appealId}/decision`;
const historyPath = `/submissions/${submissionId}/appeals/history`;
const taId = randomUUID();
const studentId = randomUUID();
const now = new Date("2026-12-27T12:00:00.000Z");
const pending = {
  appealId,
  submissionId,
  constraintId: "C2",
  explanation: "My solution uses recursion.",
  status: "pending",
  createdAt: "2026-12-24T10:00:00.000Z",
  decision: null,
};

async function fixture(t, withStore = true) {
  const inputs = [];
  const identities = {
    ta: { userId: taId, role: "ta" },
    outside: { userId: randomUUID(), role: "ta" },
    student: { userId: studentId, role: "student" },
    other: { userId: randomUUID(), role: "student" },
  };
  let appeal = pending;
  const appealStore = {
    async listForLab(input) {
      inputs.push(input);
      if (input.actorId !== taId) return { kind: "forbidden" };
      return {
        kind: "listed",
        items: [{ ...appeal, reviewId }],
        nextCursor: null,
      };
    },
    async listForStudent(input) {
      inputs.push(input);
      if (input.actorId !== studentId) return { kind: "not-found" };
      return { kind: "listed", items: [appeal] };
    },
    async decide(input) {
      inputs.push(input);
      if (input.actorId !== taId) return { kind: "forbidden" };
      if (input.appealId !== appealId) return { kind: "not-found" };
      if (appeal.status !== "pending") return { kind: "conflict" };
      appeal = {
        ...pending,
        status: input.decision,
        decision: {
          reason: input.reason,
          decidedBy: input.actorId,
          decidedAt: input.decidedAt.toISOString(),
          previousScore: 7,
          finalScore: input.decision === "accepted" ? 10 : 7,
        },
      };
      return { kind: "decided", appeal };
    },
  };
  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: (token) => identities[token],
    appealStore: withStore ? appealStore : undefined,
    now: () => now,
  }).listen(0, "127.0.0.1");
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    inputs,
    async request(path, { token = "ta", method = "GET", body } = {}) {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      assert.equal(response.headers.get("cache-control"), "no-store");
      return { status: response.status, body: await response.json() };
    },
  };
}

test("checks methods and role before reading or deciding an appeal", async (t) => {
  const f = await fixture(t);
  assert.equal((await f.request(decisionPath, { token: null })).status, 405);
  assert.equal((await f.request(listPath, { token: null })).status, 401);
  assert.equal((await f.request(listPath, { token: "student" })).status, 403);
  assert.equal((await f.request(historyPath)).status, 403);
  assert.equal((await f.request(listPath, { token: "outside" })).status, 403);
  assert.equal((await f.request(historyPath, { token: "other" })).status, 404);
});

test("scopes lists to the caller and passes the TA cursor to storage", async (t) => {
  const f = await fixture(t);
  assert.deepEqual(await f.request(`${listPath}?after=${appealId}`), {
    status: 200,
    body: { items: [{ ...pending, reviewId }], nextCursor: null },
  });
  assert.deepEqual(await f.request(historyPath, { token: "student" }), {
    status: 200,
    body: { items: [pending] },
  });
  assert.deepEqual(f.inputs, [
    { labId, actorId: taId, after: appealId },
    { submissionId, actorId: studentId },
  ]);
});

for (const decision of ["accepted", "rejected"]) {
  test(`records an ${decision} decision and exposes it in student history`, async (t) => {
    const f = await fixture(t);
    const reason = "The rule was rechecked.";
    const body = { decision, reason: `  ${reason}  ` };
    const options = { method: "POST", body };
    const expected = {
      ...pending,
      status: decision,
      decision: {
        reason,
        decidedBy: taId,
        decidedAt: now.toISOString(),
        previousScore: 7,
        finalScore: decision === "accepted" ? 10 : 7,
      },
    };
    assert.deepEqual(await f.request(decisionPath, options), {
      status: 200,
      body: expected,
    });
    assert.deepEqual(f.inputs[0], {
      labId,
      appealId,
      actorId: taId,
      decision,
      reason,
      decidedAt: now,
    });
    assert.deepEqual(await f.request(historyPath, { token: "student" }), {
      status: 200,
      body: { items: [expected] },
    });
    const repeat = await f.request(decisionPath, options);
    assert.equal(repeat.status, 409);
    assert.equal(repeat.body.type, "urn:leetkob:problem:conflict");
  });
}

test("rejects invalid paths, query values and decision bodies before storage", async (t) => {
  const f = await fixture(t);
  for (const body of [
    { decision: "pending", reason: "Wait" },
    { decision: "rejected", reason: " " },
    { decision: "rejected", reason: "😀".repeat(1001) },
    { decision: "rejected", reason: "\0" },
    { decision: "rejected", reason: "Reason", decidedBy: taId },
  ]) {
    assert.equal(
      (await f.request(decisionPath, { method: "POST", body })).status,
      400,
    );
  }
  for (const path of [
    `${listPath}?after=invalid`,
    `${listPath}?unexpected=1`,
    `/submissions/invalid/appeals/history`,
  ]) {
    assert.equal(
      (
        await f.request(path, {
          token: path.startsWith("/submissions") ? "student" : "ta",
        })
      ).status,
      400,
    );
  }
  assert.equal(f.inputs.length, 0);
});

test("returns 503 for an authenticated request when appeal storage is unavailable", async (t) => {
  const f = await fixture(t, false);
  assert.equal((await f.request(listPath)).status, 503);
});
