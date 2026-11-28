import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  createDockerCli,
  DockerCommandError,
} from "../src/judge/docker.cli.ts";

const fixture = fileURLToPath(
  new URL("../sandbox/fixtures/cli-child.mjs", import.meta.url),
);
function harness() {
  const calls = [];
  const children = [];
  const cli = createDockerCli((args, options) => {
    calls.push({ args, options });
    const child = spawn(process.execPath, [fixture, ...args], options);
    children.push(child);
    return child;
  });
  return { cli, calls, children };
}
test("executes argv without shell interpretation or sensitive environment forwarding", async () => {
  const h = harness();
  const args = ["args", "$(whoami)", "; echo unsafe", "value with spaces"];
  const result = await h.cli(args);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(JSON.parse(result.stdout.toString()), args.slice(1));
  assert.equal(h.calls[0].options.shell, false);
  assert.equal(h.calls[0].options.windowsHide, true);
  for (const key of Object.keys(h.calls[0].options.env))
    assert.ok(!/DATABASE|PASSWORD|TOKEN|MODEL|OPENAI|API_KEY/i.test(key));
});
test("transfers binary stdin/stdout without UTF-8 replacement", async () => {
  const h = harness();
  const bytes = Buffer.from([0, 255, 254, 10, 13, 128]);
  const result = await h.cli(["echo"], { input: bytes });
  assert.deepEqual(result.stdout, bytes);
  assert.equal(result.stderr.length, 0);
});
test("nonzero process exit returns bounded diagnostics for trusted driver handling", async () => {
  const result = await harness().cli(["fail"]);
  assert.equal(result.exitCode, 17);
  assert.equal(result.stderr.toString(), "SYNTHETIC_PRIVATE_DIAGNOSTIC");
});
test("timeout kills and reaps the command, with a safe error", async () => {
  const h = harness();
  await assert.rejects(
    h.cli(["hang"], { timeoutMs: 100 }),
    (error) =>
      error instanceof DockerCommandError &&
      error.code === "timeout" &&
      !Object.hasOwn(error, "stderr"),
  );
  assert.ok(
    h.children[0].exitCode !== null || h.children[0].signalCode !== null,
  );
});
test("combined stdout/stderr overflow kills and reaps the command", async () => {
  const h = harness();
  await assert.rejects(
    h.cli(["flood"], { outputLimitBytes: 1024 }),
    (error) =>
      error instanceof DockerCommandError && error.code === "output-limit",
  );
  assert.ok(
    h.children[0].exitCode !== null || h.children[0].signalCode !== null,
  );
});
test("external cancellation terminates the command and rejects as AbortError", async () => {
  const h = harness();
  const stop = new AbortController();
  const pending = h.cli(["hang"], { signal: stop.signal });
  stop.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.ok(
    h.children[0].exitCode !== null || h.children[0].signalCode !== null,
  );
});
test("pre-aborted command does not spawn", async () => {
  const h = harness();
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(h.cli(["hang"], { signal: stop.signal }), {
    name: "AbortError",
  });
  assert.equal(h.calls.length, 0);
});
test("missing executable is sanitized instead of exposing subprocess internals", async () => {
  const cli = createDockerCli((args, options) =>
    spawn("leetkob-missing-command-8e1e7c", args, options),
  );
  await assert.rejects(
    cli(["fail"]),
    (error) =>
      error instanceof DockerCommandError &&
      error.code === "spawn-failed" &&
      !error.message.includes("8e1e7c"),
  );
});
test("program may exit without reading all stdin without a false infrastructure failure", async () => {
  const h = harness();
  const result = await h.cli(["close-input"], { input: Buffer.alloc(1048576) });
  assert.equal(result.exitCode, 0);
});
for (const options of [
  { timeoutMs: 0 },
  { timeoutMs: 60001 },
  { outputLimitBytes: 0 },
  { outputLimitBytes: 20971521 },
  { input: Buffer.alloc(20971521) },
])
  test(`rejects invalid bounds ${Object.keys(options)}`, async () => {
    const h = harness();
    await assert.rejects(h.cli(["args"], options), RangeError);
    assert.equal(h.calls.length, 0);
  });
test("invalid argv is rejected before spawning", async () => {
  const h = harness();
  await assert.rejects(h.cli(["arg\0x"]), TypeError);
  assert.equal(h.calls.length, 0);
});
