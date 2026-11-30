import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, chmod, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir, userInfo } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { loadDataset } from "../src/checker/dataset.ts";
import { isBanConstraint } from "../src/checker/hard-rules.ts";
import { createDockerSandboxDriver } from "../src/judge/docker.driver.ts";
import { createSandboxJudge } from "../src/judge/sandbox.runner.ts";

const run = promisify(execFile);
const root = fileURLToPath(new URL("../../../", import.meta.url));
const cli = resolve(root, "apps/backend/src/checker/dataset.cli.ts");
const scorer = resolve(root, "eval/official/eval.mjs");
const signal = () => new AbortController().signal;

async function offline(data, output) {
  const name = `leetkob-checker-test-${randomUUID()}`;
  const current = process.platform === "win32" ? undefined : userInfo();
  const identity =
    current && current.uid !== 0 ? current : { uid: 65532, gid: 65532 };
  try {
    const result = await run(
      "docker",
      [
        "run",
        "--rm",
        "--name",
        name,
        "--network",
        "none",
        "--memory",
        "512m",
        "--memory-swap",
        "512m",
        "--pids-limit",
        "32",
        "--cpus",
        "1",
        "--read-only",
        "--user",
        `${identity.uid}:${identity.gid}`,
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges=true",
        "--tmpfs",
        `/work:rw,nosuid,nodev,noexec,size=64m,mode=0700,uid=${identity.uid},gid=${identity.gid}`,
        "--mount",
        `type=bind,source=${data},target=/data,readonly`,
        "--mount",
        `type=bind,source=${output},target=/output`,
        "-e",
        "MODEL_OFF=1",
        "leetkob-checker:pa3",
        "--data",
        "/data",
        "--predictions",
        "/output/predictions.jsonl",
      ],
      { timeout: 300000, maxBuffer: 1048576, windowsHide: true },
    );
    assert.match(result.stdout, /0 model calls/);
  } finally {
    await run("docker", ["rm", "-f", name], { windowsHide: true }).catch(
      () => {},
    );
  }
}
async function verify(data, predictions) {
  const rows = (await readFile(predictions, "utf8"))
    .trim()
    .split("\n")
    .map(JSON.parse);
  const cases = await loadDataset(data);
  assert.equal(
    rows.length,
    cases.reduce((n, c) => n + c.constraints.length, 0),
  );
  assert.equal(await readFile(`${predictions}.calls.jsonl`, "utf8"), "");
  const labels = (await readFile(join(data, "labels.jsonl"), "utf8"))
    .trim()
    .split("\n")
    .map(JSON.parse);
  for (const c of cases)
    for (const constraint of c.constraints) {
      const row = rows.find(
        (r) =>
          r.solution === c.solution && r.constraint === constraint.constraintId,
      );
      assert(row);
      if (!isBanConstraint(constraint.text))
        assert.equal(row.verdict, "unsure");
      else {
        const label = labels.find(
          (l) => l.solution === row.solution && l.constraint === row.constraint,
        );
        assert.equal(
          row.verdict,
          label.label,
          `${row.solution} ${row.constraint}`,
        );
        if (row.verdict === "violation")
          assert(
            row.evidence.some((e) => label.evidence.includes(e.line)),
            `${row.solution}: evidence line`,
          );
      }
      for (const e of row.evidence)
        assert.equal(e.text, c.source.split(/\r\n|\n|\r/)[e.line - 1]);
    }
  let exit = 0;
  const summary = `${predictions}.eval.json`;
  try {
    await run(process.execPath, [
      scorer,
      "--data",
      data,
      "--predictions",
      predictions,
      "--json",
      summary,
    ]);
  } catch (error) {
    exit = error.code;
  }
  assert([0, 1].includes(exit), "official scorer must accept predictions");
  const score = JSON.parse(await readFile(summary, "utf8"));
  assert.equal(score.wrongful, 0);
  assert.equal(score.missing, 0);
  return rows;
}
test(
  "offline checker image and host CLI agree, including every ban-list pair",
  { timeout: 600000 },
  async (t) => {
    const scratch = await mkdtemp(join(tmpdir(), "leetkob-checker-smoke-"));
    await chmod(scratch, 0o777);
    t.after(() => rm(scratch, { recursive: true, force: true }));
    for (const dataset of ["official", "own"]) {
      const data = resolve(root, "eval", dataset);
      const output = await mkdtemp(join(scratch, `${dataset}-`));
      await chmod(output, 0o777);
      await offline(data, output);
      const rows = await verify(data, join(output, "predictions.jsonl"));
      // Host coverage on own cases proves the additional adapter without doubling
      // the full official parse workload in CI.
      if (dataset === "own") {
        const predictions = join(output, "host.jsonl");
        await run(
          process.execPath,
          [
            "--import",
            "tsx",
            cli,
            "--data",
            data,
            "--predictions",
            predictions,
          ],
          {
            cwd: root,
            timeout: 180000,
            maxBuffer: 1048576,
            env: {
              ...process.env,
              MODEL_OFF: "1",
              MODEL_PROVIDER: "ckey",
              CKEY_API_KEY: "offline-sentinel-unused",
              CHECKER_OFFLINE_IMAGE: "0",
              GEMINI_API_KEY: "offline-sentinel-unused",
            },
          },
        );
        assert.deepEqual(await verify(data, predictions), rows);
      }
    }
  },
);
test(
  "five own labelled cases compile and pass all private testcases in sandbox",
  { timeout: 180000 },
  async () => {
    const data = resolve(root, "eval/own");
    const cases = await loadDataset(data);
    assert(cases.length >= 5);
    const tests = await Promise.all(
      ["01", "02", "03"].map(async (id, i) => ({
        position: i + 1,
        input: await readFile(
          join(data, "problems/sum-values/tests", `${id}.in`),
          "utf8",
        ),
        expectedOutput: await readFile(
          join(data, "problems/sum-values/tests", `${id}.out`),
          "utf8",
        ),
      })),
    );
    const driver = createDockerSandboxDriver();
    try {
      const image = await driver.resolveImage("leetkob-judge:cpp17");
      for (const c of cases) {
        const result = await createSandboxJudge(driver, image)(
          {
            submissionId: "own-case",
            language: "cpp17",
            source: c.source,
            limits: { cpuTimeSeconds: 1, memoryLimitMb: 64 },
            tests,
          },
          signal(),
        );
        assert.equal(result.verdict, "AC", c.solution);
      }
    } finally {
      await driver.close();
    }
  },
);
for (const provider of ["gemini", "ckey"])
  test(
    `CLI ${provider} stops permanent model rejection after one mocked request and exits 3`,
    { timeout: 120000 },
    async (t) => {
      const scratch = await mkdtemp(join(tmpdir(), "leetkob-provider-stop-"));
      t.after(() => rm(scratch, { recursive: true, force: true }));
      const counter = join(scratch, "requests.txt");
      const bootstrap = join(scratch, "fetch.mjs");
      await writeFile(
        bootstrap,
        `
    import {appendFileSync} from 'node:fs';
    globalThis.fetch=async (url)=>{
      if(new URL(url).origin!==${JSON.stringify(provider === "ckey" ? "https://api.xah.io" : "https://generativelanguage.googleapis.com")}) throw new Error('Unexpected endpoint');
      appendFileSync(${JSON.stringify(counter)},'request\\n');
      return new Response('private-provider-body',{status:404});
    };
  `,
      );
      const predictions = join(scratch, "predictions.jsonl");
      let failure;
      try {
        await run(
          process.execPath,
          [
            "--import",
            "tsx",
            "--import",
            pathToFileURL(bootstrap).href,
            cli,
            "--data",
            resolve(root, "eval/own"),
            "--predictions",
            predictions,
          ],
          {
            cwd: root,
            timeout: 110000,
            maxBuffer: 1048576,
            env: {
              ...process.env,
              MODEL_OFF: "0",
              MODEL_PROVIDER: provider,
              CKEY_API_KEY: "synthetic-key",
              CKEY_MODEL: "synthetic-owner/gemini-test",
              GEMINI_MODEL: "gemini-test",
              GEMINI_API_KEY: "synthetic-key",
              CHECKER_OFFLINE_IMAGE: "0",
              CHECKER_REQUEST_INTERVAL_MS: "0",
              CHECKER_PROGRESS: "1",
            },
          },
        );
      } catch (error) {
        failure = error;
      }
      assert(failure, "permanent provider failure must be nonzero");
      assert.equal(failure.code, 3);
      assert.match(failure.stdout, /HTTP 404/);
      assert(!failure.stdout.includes("private-provider-body"));
      assert(!failure.stderr.includes("synthetic-key"));
      assert.equal(await readFile(counter, "utf8"), "request\n");
      const report = JSON.parse(
        await readFile(`${predictions}.report.json`, "utf8"),
      );
      assert.equal(report.providerBlockedStatus, 404);
      assert.equal(report.provider, provider);
      assert.deepEqual(report.providerDiagnostics, [
        { request: 1, httpStatus: 404, transportCode: null },
      ]);
      const ownCases = await loadDataset(resolve(root, "eval/own"));
      assert.equal(report.calls, 1);
      assert.equal(
        report.decisions.filter((d) => d.reason === "call-limit").length,
        ownCases.length - 1,
      );
      const calls = (await readFile(`${predictions}.calls.jsonl`, "utf8"))
        .trim()
        .split("\n");
      assert.equal(calls.length, 1);
    },
  );
