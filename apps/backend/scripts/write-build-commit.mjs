import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

let commit = "";
try {
  commit = execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
    cwd: new URL("../../../", import.meta.url),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
} catch {
  // Source archives without Git metadata can still build.
}

writeFileSync(
  new URL("../dist/build-commit.txt", import.meta.url),
  commit + "\n",
);
