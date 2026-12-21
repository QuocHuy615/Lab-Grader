import type { JudgePayload } from "../worker/worker.types.js";

export type SandboxStage = "compile" | "run";
export type StopCause = "cpu" | "wall" | "memory" | "output";
export interface SandboxPolicy {
  readonly name: string;
  readonly imageId: string;
  readonly stage: SandboxStage;
  readonly cpuTimeSeconds: number;
  readonly wallTimeMs: number;
  readonly memoryLimitMb: number;
  readonly outputLimitBytes: number;
  readonly createArgs: readonly string[];
}

export interface CompileObservation {
  exitCode: number | null;
  stopCause?: StopCause;
  diagnosticBytes: number;
  artifact?: Uint8Array;
}

export interface RunObservation {
  exitCode: number | null;
  stopCause?: StopCause;
  stdout: Uint8Array;
  stderrBytes: number;
}
// The Docker implementation is available; production worker wiring is separate.
export interface SandboxDriver {
  create(policy: SandboxPolicy, signal: AbortSignal): Promise<void>;
  compile(
    policy: SandboxPolicy,
    source: string,
    signal: AbortSignal,
  ): Promise<CompileObservation>;
  run(
    policy: SandboxPolicy,
    artifact: Uint8Array,
    input: string,
    signal: AbortSignal,
  ): Promise<RunObservation>;
  remove(name: string): Promise<void>;
}

export type SandboxLimits = JudgePayload["limits"];

export type SandboxTiming = <T>(
  event: string,
  operation: () => Promise<T>,
) => Promise<T>;

export const runUntimedSandboxStep: SandboxTiming = (_event, operation) =>
  operation();
