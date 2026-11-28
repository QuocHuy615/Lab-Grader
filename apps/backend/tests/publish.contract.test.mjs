import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, test } from "node:test";
import { createApp } from "../src/app.ts";
import { ReviewError } from "../src/modules/reviews/ta-review.types.ts";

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
  const otherTaId = randomUUID();
  const studentId = randomUUID();
  let pendingReviews = 1;
  let publishedAt = null;

  const reviewStore = {
    async assertAccess(labId, actorId) {
      if (labId !== "lab-01") throw new ReviewError("not-found");
      if (actorId !== taId) throw new ReviewError("forbidden");
    },
    async listAll() {
      throw new Error("not used");
    },
    async list() {
      throw new Error("not used");
    },
    async detail() {
      throw new Error("not used");
    },
    async decide() {
      pendingReviews = 0;
      return {};
    },
    async publish(labId, actorId) {
      if (labId !== "lab-01") throw new ReviewError("not-found");
      if (actorId !== taId) throw new ReviewError("forbidden");
      if (pendingReviews > 0) {
        throw new ReviewError(
          "conflict",
          "Vẫn còn bài nộp chưa thẩm định xong trong hàng chờ.",
        );
      }
      if (publishedAt) {
        return {
          labId,
          publishedAt,
          gradedCount: 1,
          alreadyPublished: true,
        };
      }
      publishedAt = "2026-11-27T15:00:00.000Z";
      return {
        labId,
        publishedAt,
        gradedCount: 1,
        alreadyPublished: false,
      };
    },
  };

  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: (token) => {
      if (token === "ta-token")
        return { userId: taId, role: "ta", classIds: ["class-01"] };
      if (token === "other-ta-token")
        return { userId: otherTaId, role: "ta", classIds: ["class-02"] };
      if (token === "student-token")
        return { userId: studentId, role: "student", classIds: ["class-01"] };
      return undefined;
    },
    reviewStore,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  running.push(server);
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    clearPending() {
      pendingReviews = 0;
    },
  };
}

test("POST /labs/:labId/publish enforces TA role, pending-review conflict, and idempotency", async () => {
  const f = await fixture();

  // Unauthenticated -> 401
  assert.equal(
    (await fetch(f.base + "/labs/lab-01/publish", { method: "POST" })).status,
    401,
  );

  // Student -> 403
  assert.equal(
    (
      await fetch(f.base + "/labs/lab-01/publish", {
        method: "POST",
        headers: { Authorization: "Bearer student-token" },
      })
    ).status,
    403,
  );

  // Unassigned TA -> 403
  assert.equal(
    (
      await fetch(f.base + "/labs/lab-01/publish", {
        method: "POST",
        headers: { Authorization: "Bearer other-ta-token" },
      })
    ).status,
    403,
  );

  // Wrong HTTP method -> 405
  assert.equal(
    (
      await fetch(f.base + "/labs/lab-01/publish", {
        method: "GET",
        headers: { Authorization: "Bearer ta-token" },
      })
    ).status,
    405,
  );

  // Pending reviews -> 409
  const conflictRes = await fetch(f.base + "/labs/lab-01/publish", {
    method: "POST",
    headers: { Authorization: "Bearer ta-token" },
  });
  assert.equal(conflictRes.status, 409);

  // After reviews complete -> 200 published
  f.clearPending();
  const okRes = await fetch(f.base + "/labs/lab-01/publish", {
    method: "POST",
    headers: { Authorization: "Bearer ta-token" },
  });
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.labId, "lab-01");
  assert.equal(okBody.gradedCount, 1);
  assert.equal(okBody.alreadyPublished, false);

  // Idempotent second call -> alreadyPublished=true
  const secondRes = await fetch(f.base + "/labs/lab-01/publish", {
    method: "POST",
    headers: { Authorization: "Bearer ta-token" },
  });
  assert.equal(secondRes.status, 200);
  assert.equal((await secondRes.json()).alreadyPublished, true);
});
