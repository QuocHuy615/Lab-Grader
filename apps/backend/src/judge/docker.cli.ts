import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";

export type DockerFailure =
  | "spawn-failed"
  | "timeout"
  | "output-limit"
  | "aborted"
  | "stdin-failed"
  | "signal-exit"
  | "termination-failed";

export class DockerCommandError extends Error {
  constructor(public readonly code: DockerFailure) {
    super(`Sandbox Docker command failed (${code}).`);
    this.name = code === "aborted" ? "AbortError" : "DockerCommandError";
  }
}

export interface DockerCommandOptions {
  input?: Uint8Array;
  signal?: AbortSignal;
  timeoutMs?: number;
  outputLimitBytes?: number;
}

export interface DockerCommandResult {
  exitCode: number;
  stdout: Buffer;
  stderr: Buffer;
}

export type DockerCli = (
  args: readonly string[],
  options?: DockerCommandOptions,
) => Promise<DockerCommandResult>;

type SpawnConfiguration = {
  shell: false;
  windowsHide: true;
  stdio: ["pipe", "pipe", "pipe"];
  env: NodeJS.ProcessEnv;
};

type DockerSpawner = (
  args: string[],
  options: SpawnConfiguration,
) => ChildProcessWithoutNullStreams;
const environmentKeys = [
  "PATH",
  "SystemRoot",
  "WINDIR",
  "HOME",
  "USERPROFILE",
  "HOMEDRIVE",
  "HOMEPATH",
  "APPDATA",
  "LOCALAPPDATA",
  "TMP",
  "TEMP",
  "LANG",
  "LC_ALL",
  "DOCKER_HOST",
  "DOCKER_CONTEXT",
  "DOCKER_CONFIG",
  "DOCKER_TLS_VERIFY",
  "DOCKER_CERT_PATH",
];
const maximumBytes = 20_971_520;

export function createDockerCli(
  spawnDocker: DockerSpawner = (args, options) =>
    spawn("docker", args, options),
): DockerCli {
  return async (args, options = {}) => {
    const timeoutMs = options.timeoutMs ?? 10_000;
    const outputLimitBytes = options.outputLimitBytes ?? 1_048_576;
    if (
      !Number.isInteger(timeoutMs) ||
      timeoutMs < 1 ||
      timeoutMs > 60_000 ||
      !Number.isInteger(outputLimitBytes) ||
      outputLimitBytes < 1 ||
      outputLimitBytes > maximumBytes ||
      (options.input !== undefined &&
        (!(options.input instanceof Uint8Array) ||
          options.input.byteLength > maximumBytes))
    )
      throw new RangeError("Invalid Docker command bounds.");
    if (
      !Array.isArray(args) ||
      !args.length ||
      args.some((arg) => typeof arg !== "string" || arg.includes("\0"))
    )
      throw new TypeError("Invalid Docker command arguments.");
    if (options.signal?.aborted) throw new DockerCommandError("aborted");
    return new Promise((resolve, reject) => {
      let child: ChildProcessWithoutNullStreams;
      try {
        child = spawnDocker([...args], {
          shell: false,
          windowsHide: true,
          stdio: ["pipe", "pipe", "pipe"],
          env: Object.fromEntries(
            environmentKeys
              .filter((key) => process.env[key] !== undefined)
              .map((key) => [key, process.env[key]]),
          ),
        });
      } catch {
        reject(new DockerCommandError("spawn-failed"));
        return;
      }
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      let bytes = 0;
      let failure: DockerFailure | undefined;
      let settled = false;
      let terminationTimer: ReturnType<typeof setTimeout> | undefined;
      const cleanup = () => {
        clearTimeout(timer);
        if (terminationTimer) clearTimeout(terminationTimer);
        options.signal?.removeEventListener("abort", abort);
      };
      const stop = (reason: DockerFailure) => {
        if (failure || settled) return;
        failure = reason;
        child.kill("SIGKILL");
        terminationTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            cleanup();
            reject(new DockerCommandError("termination-failed"));
          }
        }, 2000);
      };
      const abort = () => stop("aborted");
      const timer = setTimeout(() => stop("timeout"), timeoutMs);
      options.signal?.addEventListener("abort", abort, { once: true });
      if (options.signal?.aborted) abort();
      const capture = (target: Buffer[], chunk: Buffer) => {
        if (failure || settled) return;
        bytes += chunk.byteLength;
        if (bytes > outputLimitBytes) {
          stop("output-limit");
          return;
        }
        target.push(Buffer.from(chunk));
      };
      child.stdout.on("data", (chunk) => capture(stdout, chunk));
      child.stderr.on("data", (chunk) => capture(stderr, chunk));
      child.once("error", () => {
        if (!failure) failure = "spawn-failed";
      });
      child.stdin.on("error", (error: NodeJS.ErrnoException) => {
        // Windows named pipes can report EOF/ECONNRESET when a program exits
        // without consuming all input. The process exit/timeout remains decisive.
        if (!["EPIPE", "EOF", "ECONNRESET"].includes(error.code ?? ""))
          stop("stdin-failed");
      });
      child.once("close", (exitCode) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (failure) reject(new DockerCommandError(failure));
        else if (exitCode === null)
          reject(new DockerCommandError("signal-exit"));
        else
          resolve({
            exitCode,
            stdout: Buffer.concat(stdout),
            stderr: Buffer.concat(stderr),
          });
      });
      child.stdin.end(options.input);
    });
  };
}
