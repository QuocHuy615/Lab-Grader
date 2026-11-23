import assert from "node:assert/strict";
import { test } from "node:test";
import { createDockerSandboxDriver } from "../src/judge/docker.driver.ts";
import { DockerCommandError } from "../src/judge/docker.cli.ts";
import { createSandboxPolicy } from "../src/judge/sandbox.policy.ts";
const imageId = `sha256:${"c".repeat(64)}`;
const artifact = Buffer.from([127, 69, 76, 70, 1, 0, 255]);
const p = (stage) =>
  createSandboxPolicy(imageId, stage, { cpuTimeSeconds: 1, memoryLimitMb: 64 });
const response = (exitCode = 0, stdout = Buffer.alloc(0)) => ({
  exitCode,
  stdout,
  stderr: Buffer.alloc(0),
});
function harness(command) {
  const calls = [];
  const removed = [];
  const cli = async (args, options) => {
    calls.push({ args, options });
    const value = await command?.(args, options);
    if (value) return value;
    if (args.includes("/bin/cat")) return response(0, artifact);
    return response();
  };
  const containers = {
    async create() {},
    async remove(name) {
      removed.push(name);
    },
    async resolveImage() {
      return imageId;
    },
  };
  return { driver: createDockerSandboxDriver(cli, containers), calls, removed };
}
test("compiles source through binary stdin then returns bounded opaque executable bytes", async () => {
  const h = harness();
  const policy = p("compile");
  const signal = new AbortController().signal;
  await h.driver.create(policy, signal);
  const source = "// source with $(shell) and spaces\nint main(){}\n";
  const result = await h.driver.compile(policy, source, signal);
  assert.deepEqual(result.artifact, artifact);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(h.calls[0].options.input, Buffer.from(source));
  assert.ok(!h.calls[0].args.join(" ").includes(source));
  assert.ok(h.calls[0].args.includes("/usr/local/bin/leetkob-limit"));
  await h.driver.remove(policy.name);
  assert.deepEqual(h.removed, [policy.name]);
});
test("runtime writes executable through stdin and keeps testcase input out of argv", async () => {
  const h = harness(() => response(0, Buffer.from("answer")));
  const policy = p("run");
  const signal = new AbortController().signal;
  await h.driver.create(policy, signal);
  const result = await h.driver.run(
    policy,
    artifact,
    "private input\n",
    signal,
  );
  assert.deepEqual(h.calls[0].options.input, artifact);
  assert.deepEqual(h.calls[1].options.input, Buffer.from("private input\n"));
  assert.ok(!h.calls[1].args.join(" ").includes("private input"));
  assert.equal(result.stdout.toString(), "answer");
});
for (const [code, cause] of [
  [200, "cpu"],
  [201, undefined],
  [137, undefined],
])
  test(`trusted runtime status ${code}`, async () => {
    const h = harness((args) =>
      args.includes("/usr/local/bin/leetkob-limit")
        ? response(code)
        : args.includes("inspect")
          ? response(0, Buffer.from("false"))
          : undefined,
    );
    const policy = p("run");
    const signal = new AbortController().signal;
    await h.driver.create(policy, signal);
    const result = await h.driver.run(policy, artifact, "", signal);
    assert.equal(result.stopCause, cause);
    assert.notEqual(result.exitCode, 0);
  });
test("only confirmed Docker OOM metadata produces a memory stop cause", async () => {
  const h = harness((args) =>
    args.includes("/usr/local/bin/leetkob-limit")
      ? response(137)
      : args.includes("inspect")
        ? response(0, Buffer.from("true"))
        : undefined,
  );
  const policy = p("run");
  const signal = new AbortController().signal;
  await h.driver.create(policy, signal);
  assert.equal(
    (await h.driver.run(policy, artifact, "", signal)).stopCause,
    "memory",
  );
});
for (const [code, cause] of [
  ["output-limit", "output"],
  ["timeout", "wall"],
])
  test(`resource failure ${code} becomes a bounded observation`, async () => {
    const h = harness((args) => {
      if (args.includes("/usr/local/bin/leetkob-limit"))
        throw new DockerCommandError(code);
    });
    const policy = p("run");
    const signal = new AbortController().signal;
    await h.driver.create(policy, signal);
    assert.equal(
      (await h.driver.run(policy, artifact, "", signal)).stopCause,
      cause,
    );
  });
for (const code of [1, 125, 126, 127, 202])
  test(`Docker/helper infrastructure status ${code} is not a student verdict`, async () => {
    const h = harness((args) =>
      args.includes("/usr/local/bin/leetkob-limit")
        ? response(code)
        : undefined,
    );
    const policy = p("compile");
    const signal = new AbortController().signal;
    await h.driver.create(policy, signal);
    await assert.rejects(
      h.driver.compile(policy, "int main(){}", signal),
      /supervisor-failed/,
    );
  });
test("failed compilation does not attempt to read an executable", async () => {
  const h = harness(() => response(201));
  const policy = p("compile");
  const signal = new AbortController().signal;
  await h.driver.create(policy, signal);
  const result = await h.driver.compile(policy, "invalid C++", signal);
  assert.equal(result.exitCode, 1);
  assert.equal(h.calls.length, 1);
  assert.equal(result.artifact, undefined);
});
test("execution requires a live matching policy, valid ELF and a single operation", async () => {
  const h = harness();
  const policy = p("run");
  const signal = new AbortController().signal;
  await assert.rejects(
    h.driver.run(policy, artifact, "", signal),
    /not-active/,
  );
  await h.driver.create(policy, signal);
  await assert.rejects(
    h.driver.run(policy, Buffer.from("script"), "", signal),
    /executable/,
  );
  await h.driver.run(policy, artifact, "", signal);
  await assert.rejects(
    h.driver.run(policy, artifact, "", signal),
    /already-used/,
  );
});
test("remove aborts an in-flight command before removing its container", async () => {
  let activeSignal;
  let ready;
  const started = new Promise((resolve) => (ready = resolve));
  const h = harness((args, options) => {
    if (!args.includes("/usr/local/bin/leetkob-limit")) return;
    activeSignal = options.signal;
    ready();
    return new Promise((_resolve, reject) =>
      options.signal.addEventListener(
        "abort",
        () => reject(new DockerCommandError("aborted")),
        { once: true },
      ),
    );
  });
  const policy = p("run");
  const signal = new AbortController().signal;
  await h.driver.create(policy, signal);
  const pending = h.driver.run(policy, artifact, "", signal);
  const rejected = assert.rejects(pending, { name: "AbortError" });
  await started;
  await h.driver.remove(policy.name);
  await rejected;
  assert.equal(activeSignal.aborted, true);
  assert.deepEqual(h.removed, [policy.name]);
  assert.equal(h.calls.length, 2);
});
