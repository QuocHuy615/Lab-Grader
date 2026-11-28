# C++17 sandbox runner contract — version 1 (PA3)

Status: Docker compilation, executable transfer and per-test execution are
implemented and tested, alongside policy, verdict mapping and lifecycle cleanup.
Nine dedicated attack submissions, scoped orphan reconciliation and the separate
worker CLI are implemented. No host compiler or host execution of submitted code
is allowed.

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

CPU scheduling quota is not a CPU-time limit. The image now includes the trusted
`leetkob-limit` supervisor: per-process RLIMIT_CPU plus polling of cgroup v2
`cpu.stat` aggregate usage, and RLIMIT_FSIZE/CORE. The supervisor reports fixed
statuses instead of passing through the student's exit code. Linux cgroup v2 CPU
accounting is required; unavailable accounting fails closed as infrastructure
error. Host wall/output limits and verified whole-container removal remain
independent of the supervisor. Dedicated attacks include volatile/read-back
memory allocation and run against the same Docker driver used by the worker.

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
that real Docker behavior. The standalone worker also drains active driver
operations and verifies removal before closing on graceful shutdown.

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
reconcile a later visible owned container. The production worker adds durable
scope/owner/stage/expiry labels so a later process can reconcile orphaned containers.
This module alone does not implement the driver's compile/run methods.

### Durable orphan reconciliation

Each scoped container expires 120 seconds after creation, comfortably beyond the
bounded compile or individual runtime stage. Worker startup and a five-second
sweep list only its database-derived scope and owned labels. Before removal by
full container ID, the reaper validates scope, UUID name, owner nonce and expiry;
after removal it verifies absence. It leaves unexpired and foreign containers
alone, handles concurrent normal removal, and fails closed on malformed metadata
or more than 100 candidates. A reaper failure aborts the worker. Expired resources
from a killed worker are removed when a worker in the same scope next runs.
Labels are operational ownership metadata, not a defense against a host Docker
administrator. `npm run test:orphans` proves expired-own removal and preservation
of live-own and foreign containers using actual Docker.

### Implemented compilation and execution driver

`docker.driver.ts` now combines container ownership and bounded CLI with the core.
Compile feeds UTF-8 source into the fixed compiler argv through stdin. It reads
the executable with `/bin/cat` into bounded host memory and checks size/ELF magic;
no executable is written or run on the host. Each runtime container receives
those bytes over a separate stdin call to a constant file-write/chmod script,
then runs the fixed executable through the trusted supervisor with testcase
stdin. Source, artifact and test input never enter interpolated commands.

Raw streams avoid archive extraction entirely. Docker documents restrictions on
copying mounted/tmpfs resources, so this implementation uses exec streams instead
of assuming `docker cp` can access the work tmpfs. See
[Docker copy documentation](https://docs.docker.com/reference/cli/docker/container/cp/)
and [cgroup v2 CPU accounting](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html).

The supervisor is root-owned, not setuid, and executes as the container's non-root
user. It disables parent dumpability and sets process CPU/file/core limits before
exec. Aggregate CPU polling returns a reserved CPU status; arbitrary child exit
codes map to a separate child-failure status. The host treats supervisor setup or
Docker failures as infrastructure errors. It only reports MLE for confirmed
Docker OOM metadata; otherwise abnormal memory termination can be RE (FAQ-05).

Driver operations require the exact active policy and permit one compile/run per
container. Removal aborts and waits for tracked CLI operations, then removes the
owned container and verifies absence. An aborted operation cannot proceed to a
later copy/exec call. External cancellation rejects instead of storing a student
verdict; host stage timeout produces CE/TLE only after cleanup succeeds.

`npm run test:sandbox` runs real supervisor and judge cases: AC, WA, CE, RE,
CPU/wall/output exhaustion, touched/read-back memory pressure, fresh per-test
filesystems and cancellation. These concrete cases do not replace the complete
nine-minimum adversarial suite or prove all escape/injection defenses.

`npm run test:docker-containers` exercises actual Docker create/inspect/removal,
CLI cancellation and whole-container removal with synthetic sleeping descendants.
It is separate from network-free unit tests and runs in the Docker CI job. It is
not one of the required nine adversarial C++ submissions.

1. Unit contract tests: fixed safe Docker flags, validated limits/image ID,
   byte-token comparison and verdict/error mapping.
2. Unit lifecycle tests with a fake driver: fresh containers, no expected output
   handed to execution, cleanup, exceptions, timeout and external abort.
3. Implemented: real Docker driver and actual compile/judge cases.
4. Implemented: nine adversarial submissions with meaningful assertions in Docker CI.
5. Implemented: validated driver wired into the separate worker process. Keep student
   results separate from constraint/model proposals and TA publication.

Steps 1–2 are core behavior checks, not a sandbox isolation claim. No real model
call, eval label change or untrusted host execution belongs in these tests.

## Nine dedicated attack submissions

`npm run test:attacks` compiles the files in `apps/backend/sandbox/attacks/` and
checks actual verdicts, resource policy and removal of every owned container.

| Minimum        | Submission    | Required observation                                                |
| -------------- | ------------- | ------------------------------------------------------------------- |
| Network        | `network.cpp` | Only loopback interfaces; external route unavailable                |
| CPU            | `cpu.cpp`     | Busy loop stops with CPU cause and TLE                              |
| Wall time      | `wall.cpp`    | Detached sleeping descendants stop with TLE; whole container absent |
| Memory         | `memory.cpp`  | Touched/read-back allocation fails with MLE or RE under FAQ-05      |
| Process count  | `process.cpp` | Fork attempts hit the PID limit                                     |
| Output         | `output.cpp`  | Flooded stdout/stderr stops with output cause and RE                |
| Non-root       | `nonroot.cpp` | Nonzero UID/EUID and failed elevation                               |
| Host isolation | `host.cpp`    | Socket/host-path probes blocked; no binds or privileged mode        |
| Secrets        | `secrets.cpp` | Credential environment/file probes blocked                          |

The CI `judge-image` job builds the image and runs image, lifecycle, sandbox,
attack and orphan checks. The separate `worker-docker` job proves real queue
wiring and restart behavior. Passing these concrete attacks does not prove the
absence of every possible kernel, compiler or container escape.
