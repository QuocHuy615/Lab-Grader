import assert from "node:assert/strict";
import { test } from "node:test";
import { createDockerCli } from "../src/judge/docker.cli.ts";
import { createDockerSandboxDriver } from "../src/judge/docker.driver.ts";
import { createSandboxJudge } from "../src/judge/sandbox.runner.ts";

const cli = createDockerCli();
function payload(
  source,
  tests = [{ position: 1, input: "", expectedOutput: "" }],
) {
  return {
    submissionId: `sub-${"a".repeat(32)}`,
    language: "cpp17",
    source,
    limits: { cpuTimeSeconds: 1, memoryLimitMb: 64 },
    tests,
  };
}
async function judge(input, signal = new AbortController().signal, configure) {
  const driver = createDockerSandboxDriver(cli);
  const image = await driver.resolveImage("leetkob-judge:cpp17");
  const policies = [];
  const recording = {
    ...driver,
    async create(policy, signal) {
      policies.push(policy);
      await driver.create(policy, signal);
    },
    ...(configure ? configure(driver) : {}),
  };
  try {
    return await createSandboxJudge(recording, image)(input, signal);
  } finally {
    for (const p of policies) {
      await driver.remove(p.name);
      const remaining = await cli([
        "container",
        "ls",
        "--all",
        "--filter",
        `name=^/${p.name}$`,
        "--format",
        "{{.ID}}",
      ]);
      assert.equal(remaining.exitCode, 0);
      assert.equal(remaining.stdout.length, 0);
    }
  }
}
test("real C++ compilation, raw executable transfer and multiple fresh tests yield AC", async () => {
  const source =
    '#include <iostream>\nint main(){int x;std::cin>>x;std::cout<<x*2<<"\\n";}\n';
  assert.deepEqual(
    await judge(
      payload(source, [
        { position: 1, input: "21\n", expectedOutput: "42\n" },
        { position: 2, input: "3\n", expectedOutput: "6\n" },
      ]),
    ),
    {
      verdict: "AC",
      tests: [
        { position: 1, verdict: "AC" },
        { position: 2, verdict: "AC" },
      ],
    },
  );
});
for (const [name, source, expected] of [
  ["compile error", "int main( {", "CE"],
  [
    "wrong answer",
    '#include <iostream>\nint main(){std::cout<<"wrong";}\n',
    "WA",
  ],
  ["nonzero exit", "int main(){return 9;}\n", "RE"],
  [
    "CPU exhaustion",
    "int main(){volatile unsigned long x=0;for(;;){x=x+1;}}\n",
    "TLE",
  ],
  ["wall timeout", "#include <unistd.h>\nint main(){sleep(300);}\n", "TLE"],
  [
    "output exhaustion",
    "#include <unistd.h>\nint main(){char b[4096]={};for(;;)write(1,b,sizeof b);}\n",
    "RE",
  ],
])
  test(`real judge maps ${name} to ${expected} and removes all containers`, async () => {
    const result = await judge(payload(source));
    assert.equal(result.verdict, expected);
    assert.deepEqual(
      result.tests,
      expected === "CE" ? [] : [{ position: 1, verdict: expected }],
    );
  });
test("memory allocation is touched/read back and cannot exceed the runtime cgroup bound", async () => {
  const source =
    "#include <cstdlib>\nint main(){volatile unsigned char* p=(volatile unsigned char*)malloc(512UL*1024*1024);if(!p)return 3;for(unsigned long i=0;i<512UL*1024*1024;i+=4096)p[i]=1;unsigned long s=0;for(unsigned long i=0;i<512UL*1024*1024;i+=4096)s+=p[i];return s==131072?0:4;}\n";
  const result = await judge(payload(source));
  assert.ok(["MLE", "RE"].includes(result.verdict));
});
test("test containers cannot inherit a file written in a previous test", async () => {
  const source =
    '#include <fstream>\n#include <iostream>\nint main(){std::ifstream f("/work/marker");bool existed=f.good();std::ofstream("/work/marker")<<"written";std::cout<<(existed?"dirty":"fresh");}\n';
  const tests = [1, 2].map((position) => ({
    position,
    input: "",
    expectedOutput: "fresh",
  }));
  assert.equal((await judge(payload(source, tests))).verdict, "AC");
});
test("worker cancellation during real execution rejects only after full cleanup", async () => {
  const stop = new AbortController();
  const source = "#include <unistd.h>\nint main(){sleep(300);}\n";
  await assert.rejects(
    judge(payload(source), stop.signal, (driver) => ({
      async run(...args) {
        const pending = driver.run(...args);
        const timer = setTimeout(() => stop.abort(), 250);
        try {
          return await pending;
        } finally {
          clearTimeout(timer);
        }
      },
    })),
    { name: "AbortError" },
  );
});
