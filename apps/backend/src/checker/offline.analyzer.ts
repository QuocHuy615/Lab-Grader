import { spawn } from "node:child_process";

// Only the standalone, model-off image uses this adapter. The host CLI continues
// to use separate sandbox containers; no student program is executed here.
export async function analyzeOffline(source: string, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<unknown>((resolve, reject) => {
    const child = spawn(
      "/usr/bin/python3",
      [
        "-B",
        "-c",
        "import resource,runpy; resource.setrlimit(resource.RLIMIT_CPU,(10,10)); " +
          "resource.setrlimit(resource.RLIMIT_FSIZE,(1048576,1048576)); " +
          "runpy.run_path('/usr/local/lib/leetkob-analyze.py',run_name='__main__')",
      ],
      {
        cwd: "/work",
        detached: true,
        env: { LANG: "C.UTF-8", TMPDIR: "/work" },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    let size = 0;
    let failed = false;
    const chunks: Buffer[] = [];
    const kill = () => {
      if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch (error) {
          if (!(
            error &&
            typeof error === "object" &&
            "code" in error &&
            error.code === "ESRCH"
          ))
            reject(new Error("Checker analysis cleanup failed."));
        }
      }
    };
    const stop = () => {
      failed = true;
      kill();
    };
    const timer = setTimeout(stop, 10000);
    signal.addEventListener("abort", stop, { once: true });
    if (signal.aborted) stop();
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 262144) stop();
        else if (stream === child.stdout) chunks.push(Buffer.from(chunk));
      });
    child.stdin.on("error", stop);
    child.on("error", () => {
      failed = true;
      reject(new Error("Checker analyzer unavailable."));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      kill();
      if (signal.aborted) return reject(signal.reason);
      if (failed || code !== 0) return resolve(undefined);
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        resolve(undefined);
      }
    });
    child.stdin.end(source, "utf8");
  });
}
