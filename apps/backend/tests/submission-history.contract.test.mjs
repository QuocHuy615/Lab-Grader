import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import http from "node:http";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import { SubmissionError } from "../src/modules/submissions/submission.types.ts";

const actor = randomUUID();
const other = randomUUID();
let currentNow = new Date("2026-11-23T10:30:00.000Z");

const openDeadline = "2026-11-23T12:00:00.000Z";
const closedDeadline = "2026-11-23T10:00:00.000Z";

function makeSubId(hexSuffix) {
  return `sub-${hexSuffix.padStart(32, "0")}`;
}

const seedItems = [
  {
    submissionId: makeSubId("1"),
    labId: "lab-open",
    labTitle: "Lab Open",
    classId: "class-a",
    className: "Class A",
    labDeadline: openDeadline,
    labAvailability: "open",
    language: "cpp17",
    status: "queued",
    submittedAt: "2026-11-23T10:25:00.000Z",
    isCounted: true,
    countedState: "provisional",
    // Extra private fields that must be stripped at public boundary:
    source: "int main() { return 0; }",
    jobId: randomUUID(),
    constraintVerdict: "violation",
  },
  {
    submissionId: makeSubId("2"),
    labId: "lab-open",
    labTitle: "Lab Open",
    classId: "class-a",
    className: "Class A",
    labDeadline: openDeadline,
    labAvailability: "open",
    language: "cpp17",
    status: "completed",
    submittedAt: "2026-11-23T10:15:00.000Z",
    verdict: "AC",
    isCounted: false,
    countedState: null,
    tests: [{ position: 1, verdict: "AC", stdin: "secret", expected: "42" }],
    unsure: true,
  },
  {
    submissionId: makeSubId("3"),
    labId: "lab-closed",
    labTitle: "Lab Closed",
    classId: "class-a",
    className: "Class A",
    labDeadline: closedDeadline,
    labAvailability: "closed",
    language: "cpp17",
    status: "completed",
    submittedAt: "2026-11-23T09:59:00.000Z",
    verdict: "WA",
    isCounted: true,
    countedState: "final",
  },
  {
    submissionId: makeSubId("4"),
    labId: "lab-closed",
    labTitle: "Lab Closed",
    classId: "class-a",
    className: "Class A",
    labDeadline: closedDeadline,
    labAvailability: "closed",
    language: "cpp17",
    status: "completed",
    submittedAt: "2026-11-23T09:50:00.000Z",
    verdict: "AC",
    isCounted: false,
    countedState: null,
  },
  {
    submissionId: makeSubId("5"),
    labId: "lab-closed",
    labTitle: "Lab Closed",
    classId: "class-a",
    className: "Class A",
    labDeadline: closedDeadline,
    labAvailability: "closed",
    language: "cpp17",
    status: "failed",
    submittedAt: "2026-11-23T09:40:00.000Z",
    isCounted: false,
    countedState: null,
  },
];

const identities = new Map([
  ["student", { userId: actor, role: "student", classIds: ["class-a"] }],
  ["other", { userId: other, role: "student", classIds: ["class-b"] }],
  ["ta", { userId: actor, role: "ta", classIds: ["class-a"] }],
  ["admin", { userId: actor, role: "admin", classIds: [] }],
  ["no-id", { role: "student", classIds: ["class-a"] }],
]);

const store = {
  async assertCanSubmit() {},
  async enqueue() {
    throw new Error("not used");
  },
  async getOwn() {
    throw new SubmissionError("not-found");
  },
  async listOwn(input) {
    if (input.actorId !== actor) {
      if (input.labId) throw new SubmissionError("not-found");
      return { items: [], nextCursor: null };
    }
    if (input.labId === "lab-missing" || input.labId === "lab-future") {
      throw new SubmissionError("not-found");
    }
    if (input.labId === "lab-error") {
      throw new Error("PRIVATE_DB_CONNECTION_STRING");
    }
    let rows = input.labId
      ? seedItems.filter((item) => item.labId === input.labId)
      : seedItems.slice();
    if (input.after) {
      const idx = rows.findIndex((item) => item.submissionId === input.after);
      rows = idx >= 0 ? rows.slice(idx + 1) : [];
    }
    const limit = 2;
    const page = rows.slice(0, limit);
    return {
      items: page,
      nextCursor:
        rows.length > limit ? page[page.length - 1].submissionId : null,
    };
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
    now: () => currentNow,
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

async function request(path = "/submissions", options = {}) {
  const { token = "student", method = "GET", headers = {} } = options;
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });
  return { response, body: method === "HEAD" ? null : await response.json() };
}

test("GET /submissions enforces method, auth, role, and query validation", async () => {
  for (const method of ["POST", "PUT", "DELETE", "HEAD"]) {
    const { response } = await request("/submissions", { method });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET");
  }

  const unauth = await request("/submissions", { token: "" });
  assert.equal(unauth.response.status, 401);
  assert.equal(unauth.response.headers.get("www-authenticate"), "Bearer");

  for (const badToken of ["ta", "admin", "no-id"]) {
    const res = await request("/submissions", { token: badToken });
    assert.equal(res.response.status, 403);
  }

  for (const badPath of [
    "/submissions?unknown=1",
    "/submissions?labId=",
    "/submissions?labId=INVALID",
    "/submissions?labId=lab-a&labId=lab-b",
    "/submissions?after=not-a-sub",
    `/submissions?after=${makeSubId("1")}&after=${makeSubId("2")}`,
  ]) {
    const res = await request(badPath);
    assert.equal(res.response.status, 400, badPath);
  }

  // fetch() and URL-string http.request strip trailing '?', so pass explicit path.
  const { port } = server.address();
  const emptyQueryStatus = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: "/submissions?",
        method: "GET",
        headers: { Authorization: "Bearer student" },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    req.on("error", reject);
    req.end();
  });
  assert.equal(emptyQueryStatus, 400);
});

test("GET /submissions returns paginated public history, strips private fields, and hides missing/future labs", async () => {
  const page1 = await request("/submissions");
  assert.equal(page1.response.status, 200);
  assert.equal(page1.response.headers.get("cache-control"), "no-store");
  assert.equal(page1.body.items.length, 2);
  assert.equal(page1.body.nextCursor, makeSubId("2"));

  // Check private fields stripped
  for (const item of page1.body.items) {
    assert.equal("source" in item, false);
    assert.equal("jobId" in item, false);
    assert.equal("constraintVerdict" in item, false);
    assert.equal("tests" in item, false);
    assert.equal("unsure" in item, false);
  }
  assert.equal(page1.body.items[0].verdict, undefined);
  assert.equal(page1.body.items[0].isCounted, true);
  assert.equal(page1.body.items[0].countedState, "provisional");
  assert.equal(page1.body.items[1].verdict, "AC");
  assert.equal(page1.body.items[1].isCounted, false);
  assert.equal(page1.body.items[1].countedState, null);

  const page2 = await request(`/submissions?after=${page1.body.nextCursor}`);
  assert.equal(page2.response.status, 200);
  assert.equal(page2.body.items.length, 2);
  assert.equal(page2.body.items[0].submissionId, makeSubId("3"));
  assert.equal(page2.body.items[0].verdict, "WA");
  assert.equal(page2.body.items[0].isCounted, true);
  assert.equal(page2.body.items[0].countedState, "final");
  assert.equal(page2.body.items[1].verdict, "AC");
  assert.equal(page2.body.items[1].isCounted, false);

  const filtered = await request("/submissions?labId=lab-closed");
  assert.equal(filtered.response.status, 200);
  assert.ok(filtered.body.items.every((item) => item.labId === "lab-closed"));

  for (const hiddenLab of ["lab-missing", "lab-future"]) {
    const res = await request(`/submissions?labId=${hiddenLab}`);
    assert.equal(res.response.status, 404);
  }

  const otherStudent = await request("/submissions", { token: "other" });
  assert.equal(otherStudent.response.status, 200);
  assert.deepEqual(otherStudent.body, { items: [], nextCursor: null });

  const dbErr = await request("/submissions?labId=lab-error");
  assert.equal(dbErr.response.status, 500);
  assert.equal(
    JSON.stringify(dbErr.body).includes("PRIVATE_DB_CONNECTION_STRING"),
    false,
  );
});

test("GET /submissions returns 503 when submissionStore is unavailable", async () => {
  const unavailableServer = createApp({
    labs: [],
    reviews: [],
    authenticate: async (token) => identities.get(token),
  }).listen(0, "127.0.0.1");
  await once(unavailableServer, "listening");
  try {
    const url = `http://127.0.0.1:${unavailableServer.address().port}/submissions`;
    const res = await fetch(url, {
      headers: { Authorization: "Bearer student" },
    });
    assert.equal(res.status, 503);
  } finally {
    await new Promise((resolve) => {
      unavailableServer.close(resolve);
      unavailableServer.closeAllConnections();
    });
  }
});
