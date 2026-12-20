import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { loadRootEnv } from "../apps/backend/src/config/env.ts";
import {
  createDatabasePool,
  withTransaction,
} from "../apps/backend/src/db/pool.ts";
import { hashPassword } from "../apps/backend/src/modules/auth/auth.password.ts";

const commit = process.argv[2];
const base = new URL(process.argv[3] ?? "https://labgrader.pro.vn/api/");
const query = new URL(process.argv[4] ?? "http://127.0.0.1:16686/");
assert.match(commit ?? "", /^[0-9a-f]{40}$/);
assert.ok(
  base.href === "https://labgrader.pro.vn/api/" ||
    (base.protocol === "http:" &&
      base.hostname === "127.0.0.1" &&
      base.pathname === "/"),
  "Use the public API or a loopback test API.",
);
assert.equal(query.protocol, "http:");
assert.equal(query.hostname, "127.0.0.1");

loadRootEnv(true);
const pool = createDatabasePool(process.env.DATABASE_URL);
const suffix = randomBytes(8).toString("hex");
const taId = randomUUID();
const studentId = randomUUID();
const classId = `class-trace-smoke-${suffix}`;
const labId = `lab-trace-smoke-${suffix}`;
const email = `trace-student-${suffix}@example.test`;
const password = randomBytes(24).toString("base64url");
let token;
let seeded = false;
let stage = "release verification";

function request(path, options = {}) {
  return fetch(new URL(path, base), {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
}

function post(path, body, bearer) {
  return request(path, {
    method: "POST",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function waitForResult(submissionId) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await request(`submissions/${submissionId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    const submission = await response.json();
    if (submission.status === "completed") return submission.result?.verdict;
    assert.notEqual(submission.status, "failed");
    await delay(2000);
  }
  throw new Error("The submission did not finish within two minutes.");
}

function traceSpans(body) {
  const batches = body
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  return batches.flatMap(({ result }) =>
    (result?.resourceSpans ?? []).flatMap(({ resource, scopeSpans }) => {
      const service = resource.attributes.find(
        ({ key }) => key === "service.name",
      )?.value.stringValue;
      return scopeSpans.flatMap(({ spans }) =>
        spans.map((span) => ({ ...span, service })),
      );
    }),
  );
}

async function verifyTrace(traceId, submissionId) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await fetch(new URL(`api/v3/traces/${traceId}`, query), {
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) {
      const spans = traceSpans(await response.text());
      const names = [
        "submission.http",
        "queue.enqueue",
        "worker.process",
        "judge.sandbox",
        "result.persist",
      ];
      const [http, enqueue, worker, sandbox, persist] = names.map((name) =>
        spans.find(
          (span) =>
            span.name === name &&
            span.attributes?.some(
              ({ key, value }) =>
                key === "submissionId" && value.stringValue === submissionId,
            ),
        ),
      );
      if (http && enqueue && worker && sandbox && persist) {
        assert.equal(http.service, "leetkob-api");
        assert.equal(worker.service, "leetkob-worker");
        assert.equal(enqueue.parentSpanId, http.spanId);
        assert.equal(worker.parentSpanId, enqueue.spanId);
        assert.equal(sandbox.parentSpanId, worker.spanId);
        assert.equal(persist.parentSpanId, worker.spanId);
        assert.ok(
          [http, enqueue, worker, sandbox, persist].every(
            (span) => span.traceId === http.traceId,
          ),
        );
        return;
      }
    } else {
      await response.text();
      assert.equal(response.status, 404);
    }
    await delay(2000);
  }
  throw new Error("The collector did not return the complete trace.");
}

try {
  const version = await request("version");
  assert.equal(version.status, 200);
  assert.ok(
    (await version.json()).commit === commit,
    "The expected release is not serving traffic.",
  );
  stage = "migration verification";
  await pool.query("SELECT traceparent FROM leetkob.judge_jobs LIMIT 0");

  stage = "synthetic fixture";
  const passwordHash = await hashPassword(password);
  await withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO leetkob.users (user_id, email, password_hash, role, locked_at)
       VALUES ($1, $2, $3, 'ta', now()), ($4, $5, $3, 'student', NULL)`,
      [taId, `trace-ta-${suffix}@example.test`, passwordHash, studentId, email],
    );
    await client.query(
      "INSERT INTO leetkob.classes (class_id, name, created_by) VALUES ($1, 'PA5 trace smoke', $2)",
      [classId, taId],
    );
    await client.query(
      `INSERT INTO leetkob.class_memberships (class_id, user_id)
       VALUES ($1, $2), ($1, $3)`,
      [classId, taId, studentId],
    );
    await client.query(
      `INSERT INTO leetkob.labs (lab_id, class_id, created_by, title, statement, opens_at, deadline)
       VALUES ($1, $2, $3, 'PA5 trace smoke', 'Print 42.', now() - interval '5 minutes', now() + interval '1 hour')`,
      [labId, classId, taId],
    );
    await client.query(
      `INSERT INTO leetkob.test_cases (lab_id, position, input, expected_output)
       VALUES ($1, 1, '', $2)`,
      [labId, "42\n"],
    );
  });
  seeded = true;

  stage = "synthetic login";
  const login = await post("auth/login", { email, password });
  assert.equal(login.status, 200);
  token = (await login.json()).token;
  assert.ok(typeof token === "string" && token.length > 0);

  stage = "public submission";
  const accepted = await post(
    `labs/${labId}/submissions`,
    {
      language: "cpp17",
      source: '#include <iostream>\nint main() { std::cout << "42\\n"; }\n',
    },
    token,
  );
  assert.equal(accepted.status, 202);
  const { submissionId } = await accepted.json();
  assert.match(submissionId ?? "", /^sub-[0-9a-f]{32}$/);
  stage = "worker result";
  assert.equal(await waitForResult(submissionId), "AC");
  stage = "collector trace";
  const {
    rows: [job],
  } = await pool.query(
    "SELECT traceparent FROM leetkob.judge_jobs WHERE submission_id = $1",
    [submissionId],
  );
  const traceId = /^00-([0-9a-f]{32})-[0-9a-f]{16}-[0-9a-f]{2}$/.exec(
    job?.traceparent,
  )?.[1];
  assert.ok(traceId, "The claimed job has no trace context.");
  await verifyTrace(traceId, submissionId);
  console.log(
    JSON.stringify({
      event: "submission.trace_verified",
      commit,
      submissionId,
      traceId,
      verdict: "AC",
    }),
  );
} catch {
  console.error(`Submission trace verification failed during ${stage}.`);
  process.exitCode = 1;
} finally {
  if (token) await post("auth/logout", undefined, token).catch(() => undefined);
  if (seeded) {
    try {
      await pool.query(
        "UPDATE leetkob.users SET locked_at = now() WHERE user_id = $1",
        [studentId],
      );
    } catch {
      console.error(
        "Could not lock the synthetic student after the trace check.",
      );
      process.exitCode = 1;
    }
  }
  await pool.end();
}
