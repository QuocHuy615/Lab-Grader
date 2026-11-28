import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.ts";
const id = `sub-${"a".repeat(32)}`;
const receipt = {
  submissionId: id,
  labId: "lab-results",
  language: "cpp17",
  status: "completed",
  submittedAt: "2026-11-24T01:00:00.000Z",
};
async function read(value, check) {
  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: async (token) =>
      token === "student"
        ? { userId: "synthetic", role: "student", classIds: [] }
        : undefined,
    submissionStore: { getOwn: async () => value },
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/submissions/${id}`,
      { headers: { Authorization: "Bearer student" } },
    );
    await check(response, await response.json());
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
for (const verdict of ["AC", "WA", "TLE", "MLE", "RE", "CE"])
  test(`completed ${verdict} exposes only ordered public test verdicts`, async () => {
    const result = {
      verdict,
      tests: verdict === "CE" ? [] : [{ position: 1, verdict }],
    };
    await read(
      {
        ...receipt,
        result,
        source: "PRIVATE_SOURCE",
        hard_rules: { secret: true },
        semantic_review: { secret: true },
        marks: 10,
      },
      async (response, body) => {
        assert.equal(response.status, 200);
        assert.deepEqual(body, { ...receipt, result });
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.ok(!JSON.stringify(body).includes("PRIVATE"));
      },
    );
  });
for (const status of ["queued", "running", "failed"])
  test(`${status} cannot expose stale stored result`, async () =>
    read(
      {
        ...receipt,
        status,
        result: { verdict: "AC", tests: [{ position: 1, verdict: "AC" }] },
        privateData: "PRIVATE",
      },
      async (response, body) => {
        assert.equal(response.status, 200);
        assert.deepEqual(body, { ...receipt, status });
      },
    ));
for (const result of [
  undefined,
  { verdict: "AC", tests: [] },
  { verdict: "AC", tests: [{ position: 1, verdict: "WA" }] },
  { verdict: "WA", tests: [{ position: 9, verdict: "WA" }] },
  {
    verdict: "AC",
    tests: [{ position: 1, verdict: "AC", input: "PRIVATE_TEST" }],
  },
])
  test("invalid or missing completed result fails closed without exposing data", async () =>
    read({ ...receipt, result }, async (response, body) => {
      assert.equal(response.status, 500);
      assert.equal(body.detail, "An unexpected error occurred.");
      assert.ok(!JSON.stringify(body).includes("PRIVATE"));
    }));
