import assert from "node:assert/strict";
import { test } from "node:test";
import { createDockerCli } from "../src/judge/docker.cli.ts";
import { createDockerContainers } from "../src/judge/docker.containers.ts";
import {
  createSandboxPolicy,
  compileCommand,
} from "../src/judge/sandbox.policy.ts";

const cli = createDockerCli();
const containers = createDockerContainers(cli);
async function check(source, expectedCode) {
  const image = await containers.resolveImage("leetkob-judge:cpp17");
  const p = createSandboxPolicy(image, "compile", {
    cpuTimeSeconds: 1,
    memoryLimitMb: 64,
  });
  try {
    await containers.create(p, new AbortController().signal);
    const built = await cli(
      [
        "exec",
        "-i",
        p.name,
        "/usr/local/bin/leetkob-limit",
        "10",
        "16777216",
        ...compileCommand,
      ],
      {
        input: Buffer.from(source),
        timeoutMs: 10000,
        outputLimitBytes: 262144,
      },
    );
    assert.equal(built.exitCode, 0);
    const result = await cli(
      [
        "exec",
        p.name,
        "/usr/local/bin/leetkob-limit",
        "1",
        "1048576",
        "/work/main",
      ],
      { timeoutMs: 5000 },
    );
    assert.equal(result.exitCode, expectedCode);
  } finally {
    await containers.remove(p.name);
  }
}
test("trusted supervisor does not accept a student's reserved exit code as its own status", async () => {
  await check("int main(){return 200;}\n", 201);
});
test("trusted supervisor detects actual CPU exhaustion inside the container", async () => {
  await check("int main(){volatile unsigned long x=0;for(;;){x=x+1;}}\n", 200);
});
