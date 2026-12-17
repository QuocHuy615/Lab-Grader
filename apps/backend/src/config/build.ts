import { readFileSync } from "node:fs";

export function readBuildCommit(): string | undefined {
  try {
    return readFileSync(
      new URL("../build-commit.txt", import.meta.url),
      "utf8",
    ).trim();
  } catch {
    return undefined;
  }
}
