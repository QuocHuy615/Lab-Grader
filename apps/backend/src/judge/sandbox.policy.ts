import { randomUUID } from "node:crypto";
import type {
  SandboxLimits,
  SandboxPolicy,
  SandboxStage,
} from "./sandbox.types.js";

export const compileCommand: readonly string[] = Object.freeze([
  "g++",
  "-std=c++17",
  "-O2",
  "-x",
  "c++",
  "-",
  "-o",
  "/work/main",
]);
export const maxArtifactBytes = 16_777_216;
export function createSandboxPolicy(
  imageId: string,
  stage: SandboxStage,
  limits: SandboxLimits,
): SandboxPolicy {
  if (!/^sha256:[a-f0-9]{64}$/.test(imageId))
    throw new RangeError("Invalid immutable sandbox image ID.");
  if (stage !== "compile" && stage !== "run")
    throw new RangeError("Invalid sandbox stage.");
  if (
    !limits ||
    !Number.isInteger(limits.cpuTimeSeconds) ||
    limits.cpuTimeSeconds < 1 ||
    limits.cpuTimeSeconds > 5 ||
    !Number.isInteger(limits.memoryLimitMb) ||
    limits.memoryLimitMb < 64 ||
    limits.memoryLimitMb > 512
  )
    throw new RangeError("Invalid sandbox limits.");
  const name = `leetkob-sandbox-${randomUUID()}`;
  const cpuTimeSeconds = stage === "compile" ? 10 : limits.cpuTimeSeconds;
  const memoryLimitMb = stage === "compile" ? 512 : limits.memoryLimitMb;
  return Object.freeze({
    name,
    imageId,
    stage,
    cpuTimeSeconds,
    memoryLimitMb,
    wallTimeMs: stage === "compile" ? 10_000 : 3000 * cpuTimeSeconds,
    outputLimitBytes: stage === "compile" ? 262_144 : 1_048_576,
    createArgs: Object.freeze([
      "create",
      "--name",
      name,
      "--network",
      "none",
      "--user",
      "65532:65532",
      "--read-only",
      "--tmpfs",
      "/work:rw,exec,nosuid,nodev,size=64m,mode=0700,uid=65532,gid=65532",
      "--memory",
      `${memoryLimitMb}m`,
      "--memory-swap",
      `${memoryLimitMb}m`,
      "--cpus",
      "1",
      "--pids-limit",
      "16",
      "--cap-drop",
      "ALL",
      "--security-opt",
      "no-new-privileges=true",
      imageId,
      "sleep",
      "infinity",
    ]),
  });
}
