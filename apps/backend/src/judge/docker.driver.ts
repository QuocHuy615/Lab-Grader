import {
  measureSubmissionStep,
  type SubmissionTelemetry,
} from "../observability/submission-telemetry.js";
import {
  createDockerCli,
  DockerCommandError,
  type DockerCli,
} from "./docker.cli.js";
import { createDockerContainers } from "./docker.containers.js";
import { compileCommand, maxArtifactBytes } from "./sandbox.policy.js";
import type {
  CompileObservation,
  RunObservation,
  SandboxPolicy,
  StopCause,
} from "./sandbox.types.js";

const supervisor = "/usr/local/bin/leetkob-limit";
function failure(code: string) {
  return new Error(`Sandbox driver failed (${code}).`);
}

function isElf(artifact: Uint8Array) {
  return (
    artifact instanceof Uint8Array &&
    artifact.byteLength >= 4 &&
    artifact.byteLength <= maxArtifactBytes &&
    artifact[0] === 127 &&
    artifact[1] === 69 &&
    artifact[2] === 76 &&
    artifact[3] === 70
  );
}

interface ActiveContainer {
  policy: SandboxPolicy;
  abort: AbortController;
  used: boolean;
  closing: boolean;
  operations: Set<Promise<unknown>>;
  removing?: Promise<void>;
}

export function createDockerSandboxDriver(
  cli: DockerCli = createDockerCli(),
  containers = createDockerContainers(cli),
  telemetry?: SubmissionTelemetry,
) {
  const active = new Map<string, ActiveContainer>();
  function perform<T>(
    policy: SandboxPolicy,
    stage: "compile" | "run",
    signal: AbortSignal,
    operation: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const state = active.get(policy.name);
    if (!state || state.policy !== policy || policy.stage !== stage)
      return Promise.reject(failure("not-active"));
    if (state.closing || signal.aborted)
      return Promise.reject(new DockerCommandError("aborted"));
    if (state.used) return Promise.reject(failure("already-used"));
    state.used = true;
    const execution = AbortSignal.any([signal, state.abort.signal]);
    const pending = Promise.resolve().then(() => operation(execution));
    state.operations.add(pending);
    void pending.then(
      () => state.operations.delete(pending),
      () => state.operations.delete(pending),
    );
    return pending;
  }
  async function remove(name: string): Promise<void> {
    const state = active.get(name);
    if (!state) return containers.remove(name);
    if (state.removing) return state.removing;
    state.closing = true;
    state.abort.abort();
    const removing = (async () => {
      const stopped = await Promise.allSettled([...state.operations]);
      await containers.remove(name);
      active.delete(name);
      if (
        stopped.some(
          (value) =>
            value.status === "rejected" &&
            value.reason instanceof DockerCommandError &&
            value.reason.code === "termination-failed",
        )
      )
        throw failure("termination-failed");
    })();
    state.removing = removing;
    try {
      await removing;
    } finally {
      state.removing = undefined;
    }
  }
  async function execution(
    policy: SandboxPolicy,
    command: readonly string[],
    input: Uint8Array,
    signal: AbortSignal,
  ): Promise<RunObservation> {
    try {
      const result = await cli(
        [
          "exec",
          "--interactive",
          policy.name,
          supervisor,
          String(policy.cpuTimeSeconds),
          String(policy.stage === "compile" ? maxArtifactBytes : 1048576),
          ...command,
        ],
        {
          input,
          signal,
          timeoutMs: policy.wallTimeMs,
          outputLimitBytes: policy.outputLimitBytes,
        },
      );
      if (result.exitCode === 0)
        return {
          exitCode: 0,
          stdout: result.stdout,
          stderrBytes: result.stderr.byteLength,
        };
      if (result.exitCode === 200)
        return {
          exitCode: null,
          stopCause: "cpu",
          stdout: Buffer.alloc(0),
          stderrBytes: result.stderr.byteLength,
        };
      if (result.exitCode === 201)
        return {
          exitCode: 1,
          stdout: result.stdout,
          stderrBytes: result.stderr.byteLength,
        };
      if (result.exitCode >= 128 && result.exitCode <= 192) {
        const inspected = await cli(
          [
            "container",
            "inspect",
            "--format",
            "{{json .State.OOMKilled}}",
            policy.name,
          ],
          { signal, timeoutMs: 10000, outputLimitBytes: 1024 },
        );
        if (inspected.exitCode !== 0) throw failure("inspect-failed");
        const value = inspected.stdout.toString().trim();
        if (!["true", "false"].includes(value))
          throw failure("invalid-oom-metadata");
        return {
          exitCode: 1,
          ...(value === "true" ? { stopCause: "memory" as StopCause } : {}),
          stdout: Buffer.alloc(0),
          stderrBytes: result.stderr.byteLength,
        };
      }
      throw failure("supervisor-failed");
    } catch (error) {
      if (
        error instanceof DockerCommandError &&
        ["timeout", "output-limit"].includes(error.code)
      )
        return {
          exitCode: null,
          stopCause: error.code === "timeout" ? "wall" : "output",
          stdout: Buffer.alloc(0),
          stderrBytes: 0,
        };
      throw error;
    }
  }
  return {
    async close() {
      const results = await Promise.allSettled([...active.keys()].map(remove));
      if (results.some((result) => result.status === "rejected"))
        throw failure("cleanup-failed");
    },
    resolveImage: containers.resolveImage,
    async create(policy: SandboxPolicy, signal: AbortSignal) {
      if (active.has(policy.name)) throw failure("already-active");
      active.set(policy.name, {
        policy,
        abort: new AbortController(),
        used: false,
        closing: false,
        operations: new Set(),
      });
      try {
        await containers.create(policy, signal);
      } catch (error) {
        await remove(policy.name);
        throw error;
      }
    },
    remove,
    async analyze(
      policy: SandboxPolicy,
      source: string,
      signal: AbortSignal,
      mode: "facts" | "comments" = "facts",
    ): Promise<unknown> {
      if (
        typeof source !== "string" ||
        Buffer.byteLength(source) > 65536 ||
        source.includes("\0")
      )
        throw failure("invalid-source");
      return perform(policy, "compile", signal, async (executionSignal) => {
        const observed = await execution(
          policy,
          [
            "/usr/bin/python3",
            "-B",
            "/usr/local/lib/leetkob-analyze.py",
            ...(mode === "comments" ? ["--comments"] : []),
          ],
          Buffer.from(source, "utf8"),
          executionSignal,
        );
        if (observed.exitCode !== 0 || observed.stopCause) return undefined;
        try {
          return JSON.parse(Buffer.from(observed.stdout).toString("utf8"));
        } catch {
          return undefined;
        }
      });
    },

    async compile(
      policy: SandboxPolicy,
      source: string,
      signal: AbortSignal,
    ): Promise<CompileObservation> {
      if (
        typeof source !== "string" ||
        !source.trim() ||
        source.includes("\0") ||
        /[\uD800-\uDFFF]/u.test(source) ||
        Buffer.byteLength(source) > 65536
      )
        throw failure("invalid-source");
      return perform(policy, "compile", signal, async (executionSignal) => {
        const observed = await measureSubmissionStep(
          telemetry,
          "sandbox.compile",
          () =>
            execution(
              policy,
              compileCommand,
              Buffer.from(source, "utf8"),
              executionSignal,
            ),
        );
        const diagnosticBytes =
          observed.stdout.byteLength + observed.stderrBytes;
        if (observed.exitCode !== 0 || observed.stopCause)
          return {
            exitCode: observed.exitCode,
            stopCause: observed.stopCause,
            diagnosticBytes,
          };
        const binary = await measureSubmissionStep(
          telemetry,
          "sandbox.artifact.read",
          async () => {
            const result = await cli(
              ["exec", policy.name, "/bin/cat", "/work/main"],
              {
                signal: executionSignal,
                timeoutMs: 10000,
                outputLimitBytes: maxArtifactBytes,
              },
            );
            if (result.exitCode !== 0 || !isElf(result.stdout))
              throw failure("invalid-executable");
            return result.stdout;
          },
        );
        return { exitCode: 0, diagnosticBytes, artifact: binary };
      });
    },

    async run(
      policy: SandboxPolicy,
      artifact: Uint8Array,
      input: string,
      signal: AbortSignal,
    ): Promise<RunObservation> {
      if (!isElf(artifact)) throw failure("invalid-executable");
      if (typeof input !== "string" || Buffer.byteLength(input) > 1048576)
        throw failure("invalid-input");
      return perform(policy, "run", signal, async (executionSignal) => {
        // This script is constant. Executable bytes and testcase input travel only
        // through separate stdin streams; no archive is extracted on the host.
        await measureSubmissionStep(
          telemetry,
          "sandbox.artifact.write",
          async () => {
            const copied = await cli(
              [
                "exec",
                "--interactive",
                policy.name,
                "sh",
                "-c",
                "umask 077; cat > /work/main && chmod 0500 /work/main",
              ],
              {
                input: artifact,
                signal: executionSignal,
                timeoutMs: 10000,
                outputLimitBytes: 65536,
              },
            );
            if (copied.exitCode !== 0) throw failure("copy-failed");
          },
        );
        return measureSubmissionStep(telemetry, "sandbox.run", () =>
          execution(
            policy,
            ["/work/main"],
            Buffer.from(input, "utf8"),
            executionSignal,
          ),
        );
      });
    },
  };
}
