import type { TestVerdict } from "../worker/worker.types.js";
import type { CompileObservation, RunObservation } from "./sandbox.types.js";
import { maxArtifactBytes } from "./sandbox.policy.js";

function validateObservation(value: {
  exitCode: number | null;
  stopCause?: string;
}) {
  if (
    !value ||
    !(
      value.exitCode === null ||
      (Number.isInteger(value.exitCode) &&
        value.exitCode >= 0 &&
        value.exitCode <= 255)
    ) ||
    (value.stopCause !== undefined &&
      !["cpu", "wall", "memory", "output"].includes(value.stopCause))
  )
    throw new TypeError("Invalid sandbox observation.");
}

function byteCount(value: number) {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new TypeError("Invalid sandbox observation byte count.");
}
const whitespace = (byte: number) => byte === 32 || (byte >= 9 && byte <= 13);
export function compareOutput(
  actual: Uint8Array,
  expected: Uint8Array,
): boolean {
  let a = 0,
    e = 0;
  while (true) {
    while (a < actual.length && whitespace(actual[a])) a++;
    while (e < expected.length && whitespace(expected[e])) e++;
    if (a === actual.length || e === expected.length)
      return a === actual.length && e === expected.length;
    while (
      a < actual.length &&
      e < expected.length &&
      !whitespace(actual[a]) &&
      !whitespace(expected[e])
    ) {
      if (actual[a++] !== expected[e++]) return false;
    }
    if (
      (a < actual.length && !whitespace(actual[a])) ||
      (e < expected.length && !whitespace(expected[e]))
    )
      return false;
  }
}

export function mapRunVerdict(
  value: RunObservation,
  expected: Uint8Array,
): TestVerdict {
  validateObservation(value);
  byteCount(value.stderrBytes);
  if (!(value.stdout instanceof Uint8Array))
    throw new TypeError("Invalid sandbox observation stdout.");
  if (value.stopCause === "memory") return "MLE";
  if (value.stopCause === "cpu" || value.stopCause === "wall") return "TLE";
  if (
    value.stopCause === "output" ||
    value.stdout.byteLength + value.stderrBytes > 1_048_576 ||
    value.exitCode !== 0
  )
    return "RE";
  return compareOutput(value.stdout, expected) ? "AC" : "WA";
}

export function readCompiledArtifact(
  value: CompileObservation,
): Uint8Array | undefined {
  validateObservation(value);
  byteCount(value.diagnosticBytes);
  if (
    value.stopCause ||
    value.exitCode !== 0 ||
    value.diagnosticBytes > 262_144
  )
    return undefined;
  if (
    !(value.artifact instanceof Uint8Array) ||
    value.artifact.byteLength < 1 ||
    value.artifact.byteLength > maxArtifactBytes
  )
    throw new TypeError("Missing or invalid sandbox executable.");
  return value.artifact;
}
