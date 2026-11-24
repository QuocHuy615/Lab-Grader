import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.ts";
const reviewId = `review-${"a".repeat(32)}`;
const item = {
  reviewId,
  submissionId: `sub-${"b".repeat(32)}`,
  status: "pending",
  submittedAt: "2026-11-24T01:00:00.000Z",
  constraintId: "C1",
  constraintText: "Use recursion.",
  deduction: 3,
  verdict: "unsure",
  evidence: [],
  reason: "model-off",
  explanation: "",
  origin: "model",
  sampledPass: false,
};
const detail = {
  ...item,
  source: "int main(){}",
  revision: "c".repeat(32),
  version: 1,
  decision: null,
  history: [],
};
const identities = {
  ta: { userId: "actor-ta", role: "ta", classIds: ["class-own"] },
  student: {
    userId: "actor-student",
    role: "student",
    classIds: ["class-own"],
  },
  admin: { userId: "actor-admin", role: "admin", classIds: ["class-own"] },
};
async function fixture(run, overrides = {}) {
  const calls = [];
  const store = {
    assertAccess: async (...args) => {
      calls.push(["access", ...args]);
    },
    list: async (...args) => {
      calls.push(["list", ...args]);
      return {
        labId: "lab-own",
        items: [item],
        pagination: { page: 1, pageSize: 20, total: 1, nextPage: null },
      };
    },
    detail: async (...args) => {
      calls.push(["detail", ...args]);
      return detail;
    },
    decide: async (...args) => {
      calls.push(["decide", ...args]);
      return { ...detail, status: "completed", version: 2 };
    },
    ...overrides,
  };
  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: async (t) => identities[t],
    reviewStore: store,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await run(`http://127.0.0.1:${server.address().port}`, calls);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
test("production queue uses authenticated database adapter with PA2 pagination", async () =>
  fixture(async (base, calls) => {
    const r = await fetch(base + "/labs/lab-own/review-queue", {
      headers: { Authorization: "Bearer ta" },
    });
    assert.equal(r.status, 200);
    assert.deepEqual((await r.json()).items, [item]);
    assert.equal(calls[0][0], "list");
    assert.equal(calls[0][2], "actor-ta");
  }));
test("detail returns original source only to TA", async () =>
  fixture(async (base) => {
    const r = await fetch(base + `/labs/lab-own/reviews/${reviewId}`, {
      headers: { Authorization: "Bearer ta" },
    });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), detail);
    assert.equal(r.headers.get("cache-control"), "no-store");
  }));
for (const [token, status] of [
  [null, 401],
  ["student", 403],
  ["admin", 403],
])
  test(`review detail rejects ${token ?? "anonymous"} before store access`, async () =>
    fixture(async (base, calls) => {
      const r = await fetch(base + `/labs/lab-own/reviews/${reviewId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      assert.equal(r.status, status);
      assert.equal(calls.length, 0);
    }));
const body = {
  verdict: "pass",
  evidence: [],
  reason: "Checked source.",
  expectedVersion: 1,
  expectedRevision: "c".repeat(32),
};
test("decision checks ownership before parsing body and uses server actor", async () =>
  fixture(async (base, calls) => {
    const r = await fetch(
      base + `/labs/lab-own/reviews/${reviewId}/decisions`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer ta",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    assert.equal(r.status, 200);
    assert.equal(calls[0][0], "access");
    assert.equal(calls.at(-1)[0], "decide");
    assert.equal(calls.at(-1)[3], "actor-ta");
  }));
for (const bad of [
  { ...body, verdict: "unsure" },
  { ...body, verdict: "violation" },
  { ...body, expectedVersion: 0 },
  { ...body, expectedRevision: "bad" },
  { ...body, role: "ta" },
  { ...body, reason: " " },
])
  test("invalid decision never reaches write store", async () =>
    fixture(async (base, calls) => {
      const r = await fetch(
        base + `/labs/lab-own/reviews/${reviewId}/decisions`,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer ta",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(bad),
        },
      );
      assert.equal(r.status, 400);
      assert.ok(!calls.some((c) => c[0] === "decide"));
    }));
test("review method and query boundaries", async () =>
  fixture(async (base) => {
    const path = base + `/labs/lab-own/reviews/${reviewId}`;
    assert.equal((await fetch(path, { method: "POST" })).status, 405);
    assert.equal(
      (
        await fetch(path + "?source=true", {
          headers: { Authorization: "Bearer ta" },
        })
      ).status,
      400,
    );
  }));
