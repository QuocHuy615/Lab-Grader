import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { createDockerCli } from "../src/judge/docker.cli.ts";
import { createDockerContainers } from "../src/judge/docker.containers.ts";
import { reapExpiredContainers } from "../src/judge/docker.reaper.ts";
import { createSandboxPolicy } from "../src/judge/sandbox.policy.ts";
test("independent reaper removes a real expired container while preserving active/other scopes", async () => {
  const cli = createDockerCli();
  const scope = randomBytes(32).toString("hex"),
    other = randomBytes(32).toString("hex");
  const expired = createDockerContainers(cli, {
    scope,
    now: () => Date.now() - 120001,
  });
  const live = createDockerContainers(cli, { scope });
  const foreign = createDockerContainers(cli, { scope: other });
  const imageId = await live.resolveImage("leetkob-judge:cpp17");
  const make = () =>
    createSandboxPolicy(imageId, "run", {
      cpuTimeSeconds: 1,
      memoryLimitMb: 64,
    });
  const a = make(),
    b = make(),
    c = make();
  try {
    for (const [manager, p] of [
      [expired, a],
      [live, b],
      [foreign, c],
    ])
      await manager.create(p, new AbortController().signal);
    assert.equal(await reapExpiredContainers(cli, scope), 1);
    for (const [p, exists] of [
      [a, false],
      [b, true],
      [c, true],
    ]) {
      const listed = await cli([
        "container",
        "ls",
        "--all",
        "--filter",
        `name=^/${p.name}$`,
        "--format",
        "{{.ID}}",
      ]);
      assert.equal(listed.exitCode, 0);
      assert.equal(Boolean(listed.stdout.length), exists);
    }
  } finally {
    await expired.remove(a.name);
    await live.remove(b.name);
    await foreign.remove(c.name);
  }
});
