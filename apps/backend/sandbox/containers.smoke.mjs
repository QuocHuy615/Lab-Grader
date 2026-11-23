import assert from "node:assert/strict";
import { test } from "node:test";
import { createDockerCli } from "../src/judge/docker.cli.ts";
import { createDockerContainers } from "../src/judge/docker.containers.ts";
import { createSandboxPolicy } from "../src/judge/sandbox.policy.ts";

const cli = createDockerCli();
const manager = createDockerContainers(cli);
async function inspect(name) {
  const result = await cli([
    "container",
    "inspect",
    "--format",
    "{{json .}}",
    name,
  ]);
  assert.equal(result.exitCode, 0);
  return JSON.parse(result.stdout.toString());
}
async function absent(name) {
  const result = await cli([
    "container",
    "ls",
    "--all",
    "--filter",
    `name=^/${name}$`,
    "--format",
    "{{.ID}}",
  ]);
  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout.toString().trim(), "");
}
test("real Docker container uses canonical bounds and is removed idempotently", async () => {
  const imageId = await manager.resolveImage("leetkob-judge:cpp17");
  const policy = createSandboxPolicy(imageId, "run", {
    cpuTimeSeconds: 1,
    memoryLimitMb: 64,
  });
  try {
    await manager.create(policy, new AbortController().signal);
    const actual = await inspect(policy.name);
    assert.equal(actual.State.Running, true);
    assert.equal(actual.Config.User, "65532:65532");
    assert.equal(actual.HostConfig.NetworkMode, "none");
    assert.equal(actual.HostConfig.ReadonlyRootfs, true);
    assert.equal(actual.HostConfig.Memory, 64 * 1024 * 1024);
    assert.equal(actual.HostConfig.MemorySwap, actual.HostConfig.Memory);
    assert.equal(actual.HostConfig.PidsLimit, 16);
    assert.equal(actual.HostConfig.Privileged, false);
    assert.deepEqual(actual.HostConfig.Binds ?? [], []);
    assert.deepEqual(actual.HostConfig.CapDrop, ["ALL"]);
    assert.ok(
      actual.HostConfig.SecurityOpt.some((value) =>
        value.startsWith("no-new-privileges"),
      ),
    );
    assert.deepEqual(Object.keys(actual.HostConfig.Tmpfs), ["/work"]);
    assert.deepEqual(actual.HostConfig.PortBindings ?? {}, {});
    assert.ok(actual.Mounts.every((mount) => mount.Type !== "bind"));
    assert.deepEqual(
      actual.Config.Env.map((value) => value.split("=")[0]).sort(),
      ["LANG", "PATH", "TMPDIR"],
    );
  } finally {
    await manager.remove(policy.name);
  }
  await manager.remove(policy.name);
  await absent(policy.name);
});
test("CLI cancellation is followed by removal of the entire container with descendants", async () => {
  const imageId = await manager.resolveImage("leetkob-judge:cpp17");
  const policy = createSandboxPolicy(imageId, "run", {
    cpuTimeSeconds: 1,
    memoryLimitMb: 64,
  });
  try {
    await manager.create(policy, new AbortController().signal);
    const detached = await cli([
      "exec",
      "--detach",
      policy.name,
      "sh",
      "-c",
      "sleep 300 & wait",
    ]);
    assert.equal(detached.exitCode, 0);
    const processes = await cli([
      "exec",
      policy.name,
      "sh",
      "-c",
      'for p in /proc/[0-9]*; do echo "$p"; done',
    ]);
    assert.equal(processes.exitCode, 0);
    assert.ok(processes.stdout.toString().trim().split("\n").length >= 4);
    const stop = new AbortController();
    const pending = cli(["exec", policy.name, "sleep", "300"], {
      signal: stop.signal,
    });
    stop.abort();
    await assert.rejects(pending, { name: "AbortError" });
    await manager.remove(policy.name);
    await absent(policy.name);
  } finally {
    await manager.remove(policy.name);
  }
});
