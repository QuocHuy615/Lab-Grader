import assert from "node:assert/strict";
import { test } from "node:test";
import { createDockerContainers } from "../src/judge/docker.containers.ts";
import { createSandboxPolicy } from "../src/judge/sandbox.policy.ts";
import { DockerCommandError } from "../src/judge/docker.cli.ts";

const imageId = `sha256:${"a".repeat(64)}`;
const containerId = "b".repeat(64);
const policy = () =>
  createSandboxPolicy(imageId, "run", { cpuTimeSeconds: 1, memoryLimitMb: 64 });
const result = (stdout = "", exitCode = 0) => ({
  exitCode,
  stdout: Buffer.from(stdout),
  stderr: Buffer.alloc(0),
});
function harness(patch = {}) {
  const calls = [];
  let existing;
  const cli = async (args, options) => {
    calls.push({ args, options });
    if (patch.command) {
      const override = await patch.command(args, options);
      if (override) return override;
    }
    if (args[0] === "image") return result(imageId + "\n");
    if (args[0] === "run") {
      if (patch.conflict) {
        existing = { name: args[args.indexOf("--name") + 1], owner: "foreign" };
        return result("", 1);
      }
      existing = {
        name: args[args.indexOf("--name") + 1],
        owner: args[args.indexOf("--label") + 1].split("=")[1],
      };
      if (patch.launchFailure) return result("", 1);
      return result(containerId + "\n");
    }
    if (args[1] === "ls") return result(existing ? containerId + "\n" : "");
    if (args[1] === "inspect")
      return result(JSON.stringify(existing?.owner) + "\n");
    if (args[1] === "rm") {
      if (!patch.keepAfterRemove) existing = undefined;
      return result(containerId + "\n");
    }
    throw new Error("Unexpected test command");
  };
  return { manager: createDockerContainers(cli), calls };
}
test("resolves an existing local image without pulling or shell arguments", async () => {
  const h = harness();
  assert.equal(await h.manager.resolveImage("leetkob-judge:cpp17"), imageId);
  assert.deepEqual(h.calls[0].args, [
    "image",
    "inspect",
    "--format",
    "{{.Id}}",
    "leetkob-judge:cpp17",
  ]);
  await assert.rejects(h.manager.resolveImage("--privileged"), RangeError);
});
test("launches with all canonical policy arguments and verifies removal", async () => {
  const h = harness();
  const p = policy();
  await h.manager.create(p, new AbortController().signal);
  const args = h.calls[0].args;
  assert.equal(h.calls.length, 1);
  const ownerIndex = args.indexOf("--label");
  assert.deepEqual(args.slice(0, ownerIndex), [
    "run",
    "--detach",
    "--pull=never",
    ...p.createArgs.slice(1, -3),
  ]);
  assert.deepEqual(args.slice(-3), p.createArgs.slice(-3));
  assert.match(
    args[args.indexOf("--label") + 1],
    /^leetkob.sandbox.owner=[a-f0-9-]{36}$/,
  );
  const before = h.calls.length;
  await h.manager.remove(p.name);
  assert.deepEqual(
    h.calls.slice(before).map(({ args }) => args.slice(0, 2)),
    [
      ["container", "inspect"],
      ["container", "rm"],
      ["container", "ls"],
    ],
  );
  assert.equal(h.calls[before].args.at(-1), containerId);
  assert.equal(h.calls[before + 1].args.at(-1), containerId);
  assert.ok(h.calls[before + 2].args.includes(`id=${containerId}`));
  const count = h.calls.length;
  await h.manager.remove(p.name);
  assert.equal(h.calls.length, count);
});
test("forged container arguments and unsafe names never reach Docker", async () => {
  const h = harness();
  const p = policy();
  await assert.rejects(
    h.manager.create(
      { ...p, createArgs: [...p.createArgs, "--privileged"] },
      new AbortController().signal,
    ),
    /policy/,
  );
  await assert.rejects(h.manager.remove("postgres"), RangeError);
  assert.equal(h.calls.length, 0);
});
test("pre-aborted creation has no side effects", async () => {
  const h = harness();
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(h.manager.create(policy(), stop.signal), {
    name: "AbortError",
  });
  assert.equal(h.calls.length, 0);
});
test("cancellation waits for launch acknowledgement before removing the placeholder", async () => {
  const stop = new AbortController();
  const launched = Promise.withResolvers();
  const acknowledgement = Promise.withResolvers();
  const h = harness({
    command: async (args) => {
      if (args[0] === "run") {
        launched.resolve();
        await acknowledgement.promise;
      }
    },
  });
  const p = policy();
  const pending = assert.rejects(h.manager.create(p, stop.signal), {
    name: "AbortError",
  });
  await launched.promise;
  stop.abort();
  const cleanup = h.manager.remove(p.name);
  assert.deepEqual(h.calls[0].args.slice(-2), ["sleep", "infinity"]);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].options.signal, undefined);
  acknowledgement.resolve();
  await Promise.all([pending, cleanup]);
  assert.equal(h.calls.filter(({ args }) => args[1] === "rm").length, 1);
});
test("a failed launch removes its own partially created container by name", async () => {
  const h = harness({ launchFailure: true });
  const p = policy();
  await assert.rejects(
    h.manager.create(p, new AbortController().signal),
    /launch-failed/,
  );
  assert.ok(h.calls.some(({ args }) => args.includes(`name=^/${p.name}$`)));
  assert.ok(
    h.calls.some(({ args }) => args[1] === "rm" && args.at(-1) === containerId),
  );
});
test("name collision never deletes a container owned by someone else", async () => {
  const h = harness({ conflict: true });
  const p = policy();
  await assert.rejects(
    h.manager.create(p, new AbortController().signal),
    /launch-failed/,
  );
  assert.ok(h.calls.some(({ args }) => args.includes(`name=^/${p.name}$`)));
  assert.ok(!h.calls.some((c) => c.args[1] === "rm"));
});
test("uncertain launch timeout is not silently treated as successful cleanup", async () => {
  const h = harness({
    command: async (args) => {
      if (args[0] === "run") throw new DockerCommandError("timeout");
    },
  });
  await assert.rejects(
    h.manager.create(policy(), new AbortController().signal),
    /creation-uncertain/,
  );
});
test("cleanup verifies absence and fails if the owned container remains", async () => {
  const h = harness({ keepAfterRemove: true });
  const p = policy();
  await h.manager.create(p, new AbortController().signal);
  await assert.rejects(h.manager.remove(p.name), /remove-failed/);
});
test("a cached ID still requires the expected owner before deletion", async () => {
  const h = harness({
    command: async (args) =>
      args[1] === "inspect" ? result(JSON.stringify("foreign")) : undefined,
  });
  const p = policy();
  await h.manager.create(p, new AbortController().signal);
  await h.manager.remove(p.name);
  assert.ok(!h.calls.some(({ args }) => args[1] === "rm"));
});
test("a failed inspect of a cached ID requires a separate absence check", async () => {
  for (const missing of [true, false]) {
    const h = harness({
      command: async (args) => {
        if (args[1] === "inspect") return result("", 1);
        if (missing && args.includes(`id=${containerId}`)) return result();
      },
    });
    const p = policy();
    await h.manager.create(p, new AbortController().signal);
    if (missing) await h.manager.remove(p.name);
    else await assert.rejects(h.manager.remove(p.name), /inspect-failed/);
    assert.ok(h.calls.some(({ args }) => args.includes(`id=${containerId}`)));
    assert.ok(!h.calls.some(({ args }) => args[1] === "rm"));
  }
});
test("an unacknowledged launch can clean up its own container by name", async () => {
  const h = harness({
    command: async (args) => {
      if (args[0] === "run") throw new DockerCommandError("timeout");
      if (args[1] === "ls" && args.some((arg) => arg.startsWith("name=")))
        return result(containerId);
      if (args[1] === "inspect") {
        const launch = h.calls[0].args;
        return result(
          JSON.stringify(launch[launch.indexOf("--label") + 1].split("=")[1]),
        );
      }
    },
  });
  const p = policy();
  await assert.rejects(h.manager.create(p, new AbortController().signal), {
    code: "timeout",
  });
  assert.ok(h.calls.some(({ args }) => args.includes(`name=^/${p.name}$`)));
  assert.ok(
    h.calls.some(({ args }) => args[1] === "rm" && args.at(-1) === containerId),
  );
});
test("concurrent remove calls share a single removal operation", async () => {
  const h = harness();
  const p = policy();
  await h.manager.create(p, new AbortController().signal);
  await Promise.all([h.manager.remove(p.name), h.manager.remove(p.name)]);
  assert.equal(h.calls.filter((c) => c.args[1] === "rm").length, 1);
});
