# C++17 sandbox runner contract — version 1 (PA3)

Status: policy, verdict mapping, lifecycle core, bounded Docker CLI and owned
container create/remove are implemented. Docker compile/run streaming, resource
enforcement and nine attack submissions are still required before running student code. No host compiler execution is
allowed. The current compiler image alone is not a complete sandbox.

## Boundary

The runner implements the worker's injected `Judge` signature. It receives the
original C++17 source, execution limits and ordered tests. Its output follows
[the worker contract](worker.md): overall AC/WA/TLE/MLE/RE/CE and per-test verdicts.
It does not call a model, publish marks, return diagnostics or expose raw output.

Compilation uses one fresh container. The resulting executable is copied into
bounded host memory as opaque bytes (at most 16 MiB), never executed on the host.
Every test runs in a separate fresh container with that executable and only that
test's stdin. The expected output stays in the trusted runner; it is never sent
to the execution container. No container/work directory is reused across tests
or submissions. Judge all tests; overall verdict is the first non-AC verdict.
CE has an empty test list.

## Container policy

Resolve the trusted compiler image tag to a local immutable `sha256:<64 hex>` ID
before judging; pull/build images outside the judging path. Each container name
is a fresh runner-generated UUID, unrelated to student/submission identity.
Only code-generated Docker arguments may be used. Source and test input must
travel via bounded stdin/archive streams, not shell interpolation or CLI flags.

| Setting                      | Compilation                         | Each test                     |
| ---------------------------- | ----------------------------------- | ----------------------------- |
| Compiler                     | `g++ -std=c++17 -O2` inside sandbox | Not invoked                   |
| CPU time                     | 10 s                                | Lab value, integer 1–5 s      |
| Wall time                    | 10 s                                | 3 × CPU seconds               |
| RAM and total RAM+swap       | 512 MiB                             | Lab value, integer 64–512 MiB |
| Processes, including threads | 16                                  | 16                            |
| Captured stdout + stderr     | 256 KiB                             | 1 MiB                         |
| Executable bytes             | At most 16 MiB                      | At most 16 MiB                |
| Work area                    | Private tmpfs, 64 MiB               | Private tmpfs, 64 MiB         |

Both stages: no network; numeric UID/GID 65532:65532; read-only root filesystem;
all capabilities dropped; no-new-privileges; Docker default seccomp retained;
one CPU of scheduling quota. The only writable work mount is Docker-managed
tmpfs at `/work` with exec/nosuid/nodev, ownership 65532:65532 and mode 0700.
No bind mount, Docker socket, host PID/IPC namespace, published port, privileged
flag, environment file or host environment forwarding is accepted. Image ENV is
the small fixed set checked by image smoke tests. Database/model credentials
must never enter container files/environment/compiler include paths.

CPU scheduling quota is not a CPU-time limit. The Docker driver must enforce CPU
time separately and report trusted stop causes. Likewise, limits in a policy
object alone are not evidence of enforcement. All nine minimums need real attack
tests, including volatile/read-back memory allocation, before production wiring.

## Verdict mapping and output comparison

Driver outcomes are trusted observations, not student-supplied JSON. Driver/API
errors, invalid observations or missing/oversize executables throw infrastructure
errors and let worker retry. Never convert them to AC or CE. A compile process
that fails or exceeds its resource limits returns CE.

For execution: confirmed memory kill -> MLE; CPU/wall limit -> TLE; output limit
or abnormal/nonzero exit -> RE. If memory failure cannot be reliably identified,
use RE as permitted by [FAQ-05](../../specs/FAQ.md#faq-05), never guess MLE solely
from exit 137. If exit is 0 and no stop cause exists, compare stdout to expected.
Stderr is counted toward the cap but never used as an answer or returned.

Output comparison is a team decision: compare byte tokens separated by ASCII
whitespace (space and bytes 09–0D), ignoring leading/trailing/repeated whitespace.
Do not coerce numbers, change case, Unicode-normalize or replace invalid UTF-8.
Thus `1 2\n` equals `1\t2`, but `12` differs from `1 2` and `1.0` differs from `1`.
Output data is bounded before comparison. Empty output matches whitespace-only
expected output. Nonzero exit is RE even when stdout matches the answer.

## Container lifecycle and cancellation

The lifecycle core uses an injected `SandboxDriver` for unit tests and future
Docker wiring. `create(spec, signal)` must settle with a known container name or
clean up an uncertain late creation. `remove(name)` is idempotent and must remove
the entire owned container and verify removal, including all descendants.

After every create attempt, finally-remove the owned name on success, compilation
failure, runtime failure, driver exception, timeout or external cancellation.
Cleanup uses its own bounded driver operation; it must not inherit the already
aborted judge signal. A cleanup error propagates as infrastructure failure.
Do not return a student verdict until removal succeeds.

Compilation/runtime wall timers cover their respective execution operation after
container creation. Timer expiry aborts that operation and requires whole-container
removal before returning CE/TLE. Killing only `docker exec` or its child process is
insufficient. External cancellation (worker shutdown, lost lease or job timeout)
aborts operations and removes the container, then rejects; it never returns a
student CE/TLE or a partial test result from that cancellation.

Driver commands (create/start/copy/inspect/remove) need their own bounded timeouts
and output limits. A driver which ignores cancellation must not start further
work or create more resources later; the lifecycle unit tests alone cannot prove
that real Docker behavior. No production worker CLI is connected in this part.

## Tests and implementation sequence

### Implemented Docker control layer

`docker.cli.ts` spawns the Docker executable with an argv array and `shell: false`.
It transfers bounded binary stdin and captures combined stdout/stderr within a
configured limit. Timeout/cancellation/output overflow kills and reaps the CLI;
it does not by itself remove a daemon-side container. Errors contain fixed codes,
never command arguments or captured diagnostics. Only OS/Docker connection
environment names are forwarded to the trusted CLI process, never database/model
variables; no host environment is passed into containers.

`docker.containers.ts` validates canonical policy arguments, resolves an existing
image to an immutable ID without pulling, creates/starts containers and removes
them by full ID after checking a fresh ownership label. Name collisions do not
authorize deletion. Concurrent removals share one operation, and absence is
verified afterward. Metadata operations are bounded at 10 seconds/64 KiB each.
Cleanup waits for bounded create/start acknowledgements rather than racing a
cancelled CLI request at the daemon.

If create times out without a known container ID and none is currently visible,
the manager reports `creation-uncertain` and retains ownership tracking. It does
not claim successful cleanup from a missing response. Calling remove again can
reconcile a later visible owned container. A durable orphan-reconciliation policy
after manager/process loss is still needed before production worker wiring.
This module alone does not implement the driver's compile/run methods.

`npm run test:docker-containers` exercises actual Docker create/inspect/removal,
CLI cancellation and whole-container removal with synthetic sleeping descendants.
It is separate from network-free unit tests and runs in the Docker CI job. It is
not one of the required nine adversarial C++ submissions.

1. Unit contract tests: fixed safe Docker flags, validated limits/image ID,
   byte-token comparison and verdict/error mapping.
2. Unit lifecycle tests with a fake driver: fresh containers, no expected output
   handed to execution, cleanup, exceptions, timeout and external abort.
3. Implement the real Docker driver and run actual compile/judge cases.
4. Add nine adversarial submissions with meaningful assertions in Docker CI.
5. Wire the validated driver into the separate worker process. Keep student
   results separate from constraint/model proposals and TA publication.

Steps 1–2 are core behavior checks, not a sandbox isolation claim. No real model
call, eval label change or untrusted host execution belongs in these tests.
