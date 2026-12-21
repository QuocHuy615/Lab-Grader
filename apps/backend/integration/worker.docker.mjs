import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { once } from "node:events";
import { before, after, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { loadRootEnv } from "../src/config/env.ts";
import { createDatabasePool } from "../src/db/pool.ts";
import { migrate } from "../src/db/migrate.ts";
import { createApp } from "../src/app.ts";
import { createPostgresSubmissionStore } from "../src/modules/submissions/submission.repository.ts";
import { createDockerCli } from "../src/judge/docker.cli.ts";
import { reapExpiredContainers } from "../src/judge/docker.reaper.ts";
import { databaseSandboxScope } from "../src/worker/worker.config.ts";
import { runProductionWorker } from "../src/worker/worker.runtime.ts";
import { modelConfig } from "../src/checker/model.config.ts";
loadRootEnv(true);
const databaseName = `leetkob_test_${randomBytes(12).toString("hex")}`;
const cli = createDockerCli();
let owner, admin, app, connection, scope, server, base, studentId, labId;
let created = false;
function local(value) {
  assert.ok(value);
  const url = new URL(value);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol));
  return url;
}
before(async () => {
  const ownerUrl = local(
      process.env.DATABASE_TEST_ADMIN_URL ?? process.env.DATABASE_ADMIN_URL,
    ),
    appUrl = local(process.env.DATABASE_TEST_URL ?? process.env.DATABASE_URL);
  assert.equal(ownerUrl.host, appUrl.host);
  assert.match(databaseName, /^leetkob_test_[a-f0-9]{24}$/);
  owner = createDatabasePool(ownerUrl.toString());
  await owner.query(`CREATE DATABASE "${databaseName}"`);
  created = true;
  ownerUrl.pathname = appUrl.pathname = `/${databaseName}`;
  connection = appUrl.toString();
  scope = databaseSandboxScope(connection);
  admin = createDatabasePool(ownerUrl.toString());
  app = createDatabasePool(connection);
  await migrate(admin);
  const taId = randomUUID();
  studentId = randomUUID();
  labId = `lab-${randomBytes(12).toString("hex")}`;
  for (const [id, role] of [
    [taId, "ta"],
    [studentId, "student"],
  ])
    await app.query(
      "INSERT INTO leetkob.users(user_id,email,password_hash,role) VALUES($1,$2,$3,$4)",
      [
        id,
        `${id}@example.test`,
        `unusable:${randomBytes(24).toString("hex")}`,
        role,
      ],
    );
  await app.query(
    "INSERT INTO leetkob.classes(class_id,name,created_by) VALUES('class-worker-docker','Worker test',$1)",
    [taId],
  );
  await app.query(
    "INSERT INTO leetkob.class_memberships(class_id,user_id) VALUES('class-worker-docker',$1)",
    [studentId],
  );
  await app.query(
    `INSERT INTO
       leetkob.labs (lab_id, class_id, created_by, title, statement, opens_at, deadline)
     VALUES (
         $1,
         'class-worker-docker',
         $2,
         'Echo',
         'Echo',
         '2026-01-01',
         '2099-01-01'
       )`,
    [labId, taId],
  );
  await app.query(
    "INSERT INTO leetkob.test_cases(lab_id,position,input,expected_output) VALUES($1,1,'42','42')",
    [labId],
  );
  server = createApp({
    labs: [],
    reviews: [],
    authenticate: () => ({
      userId: studentId,
      role: "student",
      classIds: ["class-worker-docker"],
    }),
    submissionStore: createPostgresSubmissionStore(app),
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server)
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  if (scope) await reapExpiredContainers(cli, scope, Date.now() + 121000);
  if (app) await app.end();
  if (admin) await admin.end();
  if (owner)
    try {
      if (created) {
        assert.match(databaseName, /^leetkob_test_[a-f0-9]{24}$/);
        await owner.query(`DROP DATABASE "${databaseName}"`);
      }
    } finally {
      await owner.end();
    }
});
async function submit(sleep = 0, suppliedSource) {
  const source =
    suppliedSource ??
    `#include <iostream>\n#include <unistd.h>\nint main(){sleep(${sleep});int x;std::cin>>x;std::cout<<x;}\n`;
  const response = await fetch(`${base}/labs/${labId}/submissions`, {
    method: "POST",
    headers: {
      Authorization: "Bearer synthetic",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ language: "cpp17", source }),
  });
  assert.equal(response.status, 202);
  return response.json();
}
function worker(onceOnly = true, image = "leetkob-judge:cpp17") {
  const child = fork(
    new URL("../src/worker/index.ts", import.meta.url),
    onceOnly ? ["--once"] : [],
    {
      execArgv: ["--import", "tsx"],
      stdio: ["ignore", "pipe", "pipe", "ipc"],
      env: {
        ...Object.fromEntries(
          [
            "SystemRoot",
            "PATH",
            "TEMP",
            "TMP",
            "HOME",
            "USERPROFILE",
            "APPDATA",
            "LOCALAPPDATA",
          ]
            .filter((key) => process.env[key])
            .map((key) => [key, process.env[key]]),
        ),
        DATABASE_URL: connection,
        JUDGE_IMAGE: image,
        MODEL_OFF: "1",
      },
    },
  );
  let output = "";
  child.stdout.on("data", (bytes) => {
    output += bytes.toString();
  });
  child.stderr.on("data", () => {});
  const exited = once(child, "exit");
  return {
    child,
    async exit() {
      let timer;
      try {
        return await Promise.race([
          exited,
          new Promise((_resolve, reject) => {
            timer = setTimeout(
              () => reject(new Error("Worker did not exit in time.")),
              60000,
            );
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    },
    async stop() {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
        await exited;
      }
    },
    output: () => output,
  };
}
test("stopped worker accepts HTTP submission; real worker judges it once across restarts", async () => {
  const receipt = await submit();
  assert.equal(receipt.status, "queued");
  const first = worker();
  try {
    assert.equal((await first.exit())[0], 0);
    assert.match(first.output(), /worker ready/);
    const events = first
      .output()
      .split(/\r?\n/)
      .filter((line) => line.startsWith("{"))
      .map((line) => JSON.parse(line))
      .filter((event) => event.submissionId === receipt.submissionId);
    const sandbox = events.find(({ event }) => event === "judge.sandbox");
    assert.ok(sandbox);
    const phases = events.filter(
      ({ parentSpanId }) => parentSpanId === sandbox.spanId,
    );
    assert.deepEqual(
      phases.map(({ event }) => event),
      [
        "sandbox.launch",
        "sandbox.compile",
        "sandbox.artifact.read",
        "sandbox.cleanup",
        "sandbox.launch",
        "sandbox.artifact.write",
        "sandbox.run",
        "sandbox.cleanup",
      ],
    );
    for (const phase of phases) {
      assert.equal(phase.traceId, sandbox.traceId);
      assert.ok(Number.isFinite(phase.durationMs) && phase.durationMs >= 0);
      if (phase.event === "sandbox.cleanup") {
        const steps = events.filter(
          ({ parentSpanId }) => parentSpanId === phase.spanId,
        );
        assert.deepEqual(
          steps.map(({ event }) => event),
          [
            "sandbox.cleanup.inspect",
            "sandbox.cleanup.remove",
            "sandbox.cleanup.verify",
          ],
        );
        for (const step of steps) {
          assert.equal(step.traceId, sandbox.traceId);
          assert.ok(Number.isFinite(step.durationMs) && step.durationMs >= 0);
        }
      }
    }
  } finally {
    await first.stop();
  }
  const result = await app.query(
    `SELECT
       verdict,
       tests
     FROM leetkob.judge_results
     WHERE submission_id = $1`,
    [receipt.submissionId],
  );
  assert.deepEqual(result.rows, [
    { verdict: "AC", tests: [{ position: 1, verdict: "AC" }] },
  ]);
  const second = worker();
  try {
    assert.equal((await second.exit())[0], 0);
  } finally {
    await second.stop();
  }
  assert.equal(
    (
      await app.query(
        `SELECT count(*)::int AS n
         FROM leetkob.judge_results
         WHERE submission_id = $1`,
        [receipt.submissionId],
      )
    ).rows[0].n,
    1,
  );
  const read = await fetch(`${base}/submissions/${receipt.submissionId}`, {
    headers: { Authorization: "Bearer synthetic" },
  });
  const body = await read.json();
  assert.equal(body.status, "completed");
  assert.deepEqual(Object.keys(body).sort(), [
    "labId",
    "language",
    "result",
    "status",
    "submissionId",
    "submittedAt",
  ]);
  assert.deepEqual(body.result, {
    verdict: "AC",
    tests: [{ position: 1, verdict: "AC" }],
  });
});
test("killed real worker leaves scoped orphan; reaper and replacement recover exactly one result", async () => {
  const receipt = await submit(2);
  const first = worker(false);
  let second;
  try {
    const deadline = Date.now() + 30000;
    let orphanId;
    while (Date.now() < deadline) {
      const list = await cli([
        "container",
        "ls",
        "--no-trunc",
        "--filter",
        `label=leetkob.sandbox.scope=${scope}`,
        "--filter",
        "label=leetkob.sandbox.stage=run",
        "--format",
        "{{.ID}}",
      ]);
      assert.equal(list.exitCode, 0);
      orphanId = list.stdout.toString().trim();
      if (orphanId) break;
      await delay(100);
    }
    assert.ok(
      orphanId,
      "Real worker must reach a runtime container before being killed.",
    );
    await first.stop();
    const expired = await admin.query(
      `UPDATE leetkob.judge_jobs
       SET
         lease_until = clock_timestamp() - interval '1 second'
       WHERE submission_id = $1
         AND status = 'running'`,
      [receipt.submissionId],
    );
    assert.equal(expired.rowCount, 1);
    // Simulate passage of only this disposable database scope's 120-second TTL.
    assert.ok(
      (await reapExpiredContainers(cli, scope, Date.now() + 121000)) >= 1,
    );
    second = worker();
    assert.equal((await second.exit())[0], 0);
    const rows = await app.query(
      `SELECT
         j.status,
         j.attempts,
         r.verdict
       FROM leetkob.judge_jobs j
         JOIN leetkob.judge_results r USING (job_id, submission_id)
       WHERE j.submission_id = $1`,
      [receipt.submissionId],
    );
    assert.deepEqual(rows.rows, [
      { status: "completed", attempts: 2, verdict: "AC" },
    ]);
  } finally {
    await first.stop();
    await second?.stop();
  }
});

test("graceful real-worker shutdown removes active containers without storing a partial result", async () => {
  const receipt = await submit(2);
  const current = worker(false);
  try {
    const deadline = Date.now() + 30000;
    let running = false;
    while (Date.now() < deadline) {
      const list = await cli([
        "container",
        "ls",
        "--filter",
        `label=leetkob.sandbox.scope=${scope}`,
        "--filter",
        "label=leetkob.sandbox.stage=run",
        "--format",
        "{{.ID}}",
      ]);
      assert.equal(list.exitCode, 0);
      if (list.stdout.length) {
        running = true;
        break;
      }
      await delay(100);
    }
    assert.ok(running);
    current.child.send({ type: "shutdown" });
    assert.equal((await current.exit())[0], 0);
    const containers = await cli([
      "container",
      "ls",
      "--all",
      "--filter",
      `label=leetkob.sandbox.scope=${scope}`,
      "--format",
      "{{.ID}}",
    ]);
    assert.equal(containers.exitCode, 0);
    assert.equal(containers.stdout.length, 0);
    assert.equal(
      (
        await app.query(
          `SELECT count(*)::int AS n
           FROM leetkob.judge_results
           WHERE submission_id = $1`,
          [receipt.submissionId],
        )
      ).rows[0].n,
      0,
    );
    assert.equal(
      (
        await app.query(
          `SELECT status
           FROM leetkob.judge_jobs
           WHERE submission_id = $1`,
          [receipt.submissionId],
        )
      ).rows[0].status,
      "running",
    );
  } finally {
    await current.stop();
  }
});
test("missing image fails startup without claiming the queued submission", async () => {
  const receipt = await submit();
  const current = worker(true, "leetkob-nonexistent-image:startup-test");
  try {
    assert.equal((await current.exit())[0], 1);
    assert.ok(!current.output().includes("worker ready"));
    const row = (
      await app.query(
        `SELECT
           status,
           attempts
         FROM leetkob.judge_jobs
         WHERE submission_id = $1`,
        [receipt.submissionId],
      )
    ).rows[0];
    assert.deepEqual(row, { status: "queued", attempts: 0 });
  } finally {
    await current.stop();
  }
});

test("real Accepted submission stores AST violation and exact evidence privately; WA skips rules", async () => {
  // Earlier recovery tests deliberately leave recoverable fixture jobs behind.
  // Finish only these disposable test jobs before asserting this new intake.
  await admin.query(
    `UPDATE leetkob.judge_jobs
     SET
       status = 'failed',
       claim_token = NULL,
       lease_until = NULL
     WHERE status IN ('queued', 'running')`,
  );
  await app.query(
    `INSERT INTO
       leetkob.constraints (lab_id, constraint_id, position, text, deduction_units)
     VALUES
       ($1, 'C1', 1, $2, 300),
       ($1, 'C2', 2, 'Use recursion.', 400)`,
    [labId, "Do not call `std::sort`."],
  );
  try {
    for (const accepted of [true, false]) {
      const code =
        "#include <algorithm>\n#include <iostream>\nint main(){int a[2]={2,1};std::sort(a,a+2);std::cout<<" +
        (accepted ? "42" : "999") +
        ";}";
      const receipt = await submit(0, code);
      const current = worker();
      try {
        assert.equal((await current.exit())[0], 0);
      } finally {
        await current.stop();
      }
      const saved = (
        await app.query(
          `SELECT
             verdict,
             hard_rules
           FROM leetkob.judge_results
           WHERE submission_id = $1`,
          [receipt.submissionId],
        )
      ).rows[0];
      assert.equal(saved.verdict, accepted ? "AC" : "WA");
      if (accepted) {
        assert.deepEqual(saved.hard_rules.report.decisions, [
          {
            constraintId: "C1",
            verdict: "violation",
            reason: "banned-symbol",
            evidence: [{ line: 3, text: code.split("\n")[2] }],
          },
        ]);
        assert.deepEqual(saved.hard_rules.report.semantic, ["C2"]);
      } else assert.equal(saved.hard_rules, null);
      const response = await fetch(
        `${base}/submissions/${receipt.submissionId}`,
        { headers: { Authorization: "Bearer synthetic" } },
      );
      assert.equal(response.status, 200);
      const own = await response.json();
      assert.deepEqual(Object.keys(own).sort(), [
        "labId",
        "language",
        "result",
        "status",
        "submissionId",
        "submittedAt",
      ]);
      assert.deepEqual(own.result, {
        verdict: accepted ? "AC" : "WA",
        tests: [{ position: 1, verdict: accepted ? "AC" : "WA" }],
      });
      assert.equal(own.status, "completed");
    }
  } finally {
    await app.query("DELETE FROM leetkob.constraints WHERE lab_id=$1", [labId]);
  }
});

test("real worker stores bounded fake-model proposals after AST, including schema/evidence/timeout failures", async () => {
  await app.query(
    `INSERT INTO
       leetkob.constraints (lab_id, constraint_id, position, text, deduction_units)
     VALUES
       ($1, 'C1', 1, $2, 300),
       ($1, 'C2', 2, 'Use recursion.', 400)`,
    [labId, "Do not call `std::sort`."],
  );
  const code = `// ${studentId}@example.test\n#include <algorithm>\n#include <iostream>\nint main(){int a[2]={};std::sort(a,a+2);std::cout<<42;}`;
  const valid = {
    constraintId: "C2",
    verdict: "violation",
    evidence: [{ line: 4, text: code.split("\n")[3] }],
    reason: "No recursion in this synthetic program.",
  };
  try {
    for (const [reason, provider] of [
      [
        "model-decision",
        async () => ({
          value: valid,
          metadata: {
            requestId: "synthetic-response",
            model: "fake-gemini",
            inputTokens: 20,
            outputTokens: 10,
          },
        }),
      ],
      ["invalid-schema", async () => ({ value: { ...valid, deduction: 4 } })],
      [
        "evidence-mismatch",
        async () => ({
          value: { ...valid, evidence: [{ line: 4, text: "invented" }] },
        }),
      ],
      ["timeout", async () => new Promise(() => {})],
      [
        "provider-error",
        async () => {
          throw Error("synthetic HTTP429");
        },
      ],
    ]) {
      const receipt = await submit(0, code);
      let calls = 0;
      await runProductionWorker({
        pool: app,
        cli,
        scope,
        image: "leetkob-judge:cpp17",
        once: true,
        signal: new AbortController().signal,
        model: modelConfig({
          MODEL_OFF: "0",
          GEMINI_API_KEY: "synthetic-key",
          GEMINI_MODEL: "gemini-test",
          MODEL_TIMEOUT_MS: "30",
        }),
        provider: async (input, signal) => {
          calls++;
          assert.equal(input.constraint.constraintId, "C2");
          assert.ok(!JSON.stringify(input).includes(studentId));
          assert.ok(!JSON.stringify(input).includes("example.test"));
          return provider(input, signal);
        },
      });
      assert.equal(calls, 1);
      const stored = (
        await app.query(
          `SELECT
             hard_rules,
             semantic_review
           FROM leetkob.judge_results
           WHERE submission_id = $1`,
          [receipt.submissionId],
        )
      ).rows[0];
      assert.equal(stored.hard_rules.report.decisions[0].verdict, "violation");
      assert.equal(stored.semantic_review.report.decisions[0].reason, reason);
      assert.equal(
        stored.semantic_review.report.decisions[0].verdict,
        reason === "model-decision" ? "violation" : "unsure",
      );
      assert.equal(stored.semantic_review.report.calls.length, 1);
      const response = await fetch(
        `${base}/submissions/${receipt.submissionId}`,
        { headers: { Authorization: "Bearer synthetic" } },
      );
      assert.equal(response.status, 200);
      const ownResult = await response.json();
      assert.deepEqual(Object.keys(ownResult).sort(), [
        "labId",
        "language",
        "result",
        "status",
        "submissionId",
        "submittedAt",
      ]);
      assert.deepEqual(ownResult.result, {
        verdict: "AC",
        tests: [{ position: 1, verdict: "AC" }],
      });
    }
  } finally {
    await app.query("DELETE FROM leetkob.constraints WHERE lab_id=$1", [labId]);
  }
});
