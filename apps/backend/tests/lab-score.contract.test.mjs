import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, test } from "node:test";
import { createApp } from "../src/app.ts";

const running = [];
after(async () => {
  for (const server of running)
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
      server.closeAllConnections();
    });
});

async function fixture() {
  const taId = randomUUID();
  const labStore = {
    async assertCanCreate() {},
    async create(input, clock) {
      return {
        labId: `lab-${randomUUID()}`,
        classId: input.classId,
        title: input.title,
        statement: input.statement,
        opensAt: input.opensAt,
        deadline: input.deadline,
        maxScore: input.maxScore ?? 10,
        constraints: input.constraints.map((c, i) => ({
          constraintId: `C${i + 1}`,
          ...c,
        })),
        testCount: input.tests.length,
        limits: input.limits,
        createdAt: clock().toISOString(),
      };
    },
  };
  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: (token) =>
      token === "ta-token"
        ? { userId: taId, role: "ta", classIds: ["class-01"] }
        : undefined,
    labStore,
    now: () => new Date("2026-11-26T00:00:00.000Z"),
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  running.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

function basePayload(extra = {}) {
  return {
    title: "Lab with score",
    statement: "Solve the task.",
    opensAt: "2026-11-26T00:00:00.000Z",
    deadline: "2026-11-28T00:00:00.000Z",
    constraints: [{ text: "No std::sort", deduction: 2 }],
    tests: [{ input: "1\n", expectedOutput: "1\n" }],
    ...extra,
  };
}

test("create lab defaults maxScore to 10 and accepts custom maxScore", async () => {
  const base = await fixture();

  const defRes = await fetch(base + "/classes/class-01/labs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer ta-token",
    },
    body: JSON.stringify(basePayload()),
  });
  assert.equal(defRes.status, 201);
  assert.equal((await defRes.json()).maxScore, 10);

  const customRes = await fetch(base + "/classes/class-01/labs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer ta-token",
    },
    body: JSON.stringify(basePayload({ maxScore: 25.5 })),
  });
  assert.equal(customRes.status, 201);
  assert.equal((await customRes.json()).maxScore, 25.5);
});

for (const badScore of [0, -5, 100.5, 10.123, "10", null]) {
  test(`create lab rejects invalid maxScore ${JSON.stringify(badScore)}`, async () => {
    const base = await fixture();
    const res = await fetch(base + "/classes/class-01/labs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer ta-token",
      },
      body: JSON.stringify(basePayload({ maxScore: badScore })),
    });
    assert.equal(res.status, 400);
  });
}
