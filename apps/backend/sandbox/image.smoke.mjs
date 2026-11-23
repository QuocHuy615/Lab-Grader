import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

// Opt-in Docker checks, separate from network-free npm test. Build the image first.
const image = "leetkob-judge:cpp17";
function docker(args, options = {}) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 1_048_576,
    ...options,
  });
}
test("judge image has a non-root default, private workdir and no baked application secrets", () => {
  const [metadata] = JSON.parse(docker(["image", "inspect", image]));
  assert.equal(metadata.Config.User, "65532:65532");
  assert.equal(metadata.Config.WorkingDir, "/work");
  assert.deepEqual(metadata.Config.Cmd, ["g++", "--version"]);
  assert.deepEqual(Object.keys(metadata.Config.Volumes ?? {}), []);
  const variables = metadata.Config.Env.map((entry) =>
    entry.slice(0, entry.indexOf("=")),
  ).sort();
  assert.deepEqual(variables, ["LANG", "PATH", "TMPDIR"]);
});
test("image compiles and runs a synthetic C++17 program entirely inside the container", () => {
  const name = `leetkob-image-smoke-${randomUUID()}`;
  const source = `#include <algorithm>
#include <iostream>
#include <optional>
#include <vector>
#if __cplusplus != 201703L
#error Expected C++17
#endif
int main() {
  std::vector<int> values{20, 2, 10};
  std::sort(values.begin(), values.end());
  std::optional<int> answer{values[0] + values[1] + values[2] + 10};
  std::cout << *answer << '\\n';
}
`;
  let output;
  try {
    // These bounds protect this smoke check. They are NOT the future runner or
    // proof of the nine sandbox minimums. No host bind mounts/env files are used.
    output = docker(
      [
        "run",
        "--rm",
        "--name",
        name,
        "--interactive",
        "--network",
        "none",
        "--read-only",
        "--tmpfs",
        "/work:rw,exec,nosuid,nodev,size=64m,mode=0700,uid=65532,gid=65532",
        "--memory",
        "256m",
        "--memory-swap",
        "256m",
        "--cpus",
        "1",
        "--pids-limit",
        "16",
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges=true",
        image,
        "sh",
        "-c",
        'set -eu; test "$(id -u)" = 65532; cat > main.cpp; g++ -std=c++17 -O2 main.cpp -o main; ./main',
      ],
      { input: source },
    );
  } finally {
    // CLI timeout alone does not guarantee container removal. Always clean up
    // ONLY this check's random container, including after compilation failures.
    const remaining = docker([
      "container",
      "ls",
      "--all",
      "--quiet",
      "--filter",
      `name=^/${name}$`,
    ]).trim();
    if (remaining) docker(["container", "rm", "--force", name]);
  }
  assert.equal(output, "42\n");
});
