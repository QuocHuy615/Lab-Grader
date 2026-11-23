# C++17 judge image — first sandbox step

The image provides a compiler, non-root work directory and trusted CPU/file-limit
supervisor. The backend Docker driver now uses it for real compilation and test
execution, including the standalone queue worker and nine dedicated attacks.
The default image command itself only prints the compiler version.
The image also includes Debian libclang 14 Python bindings and the root-owned
read-only AST extraction script. Parsing runs as UID 65532 inside a fresh
compile-policy container and never executes submitted code. Rebuild the image
after script changes; `npm run test:hard-rules` exercises real AST extraction.

## Build and inspect locally

Use Docker Desktop with Linux containers on Windows, or Docker Engine on Linux.
From the repository root:

```powershell
npm run judge:build
npm run test:judge-image
npm run test:docker-containers
npm run test:sandbox
```

The build command is equivalent to:

```sh
docker build --tag leetkob-judge:cpp17 docker/judge
```

The context is only `docker/judge`, with an allowlist `.dockerignore`. Only the
trusted `limit-run.c` helper source is copied and compiled inside the image.
The image does not copy application code, student submissions, tests, `.env`, database passwords
or model credentials from the repository. Do not change the context to the whole
repository or add a broad `COPY .` instruction.

`docker/judge/Dockerfile` pins the Debian Bookworm slim base by digest. It installs
the Debian `g++` package without recommended packages, then removes APT index
files. The validated local build used g++ 12.2.0. Package versions come from
Debian repositories at build time, so pinning the base digest alone is not a
bit-for-bit reproducibility guarantee. A future deployed runner should refer to
the exact built image ID/digest when starting containers.

Image defaults:

| Setting                                 | Value                                                     |
| --------------------------------------- | --------------------------------------------------------- |
| User/group                              | `65532:65532` (`judge`), no login shell or home directory |
| Working directory                       | `/work`, owned by judge, mode 0700                        |
| Temporary files                         | `TMPDIR=/work`                                            |
| Locale                                  | `C.UTF-8`                                                 |
| Default command                         | `g++ --version`                                           |
| Compilation command used by smoke check | `g++ -std=c++17 -O2 main.cpp -o main`                     |

The default command prints the compiler version; it does not accept or judge a
student submission. The root-owned compiler/system files remain separate from
the writable work area. The user UID is intentionally above Debian's default
interactive-user range; useradd may emit a nonfatal range warning during build.

## What the smoke tests prove

`apps/backend/sandbox/image.smoke.mjs` runs only through the explicit Docker test
command, not ordinary network-free `npm test`. It checks image metadata, default
non-root UID, the private work directory, no declared volumes and only the
expected baked environment names. It also passes a synthetic source through
stdin, compiles it and runs the executable inside the container. The source
requires C++17 and uses the standard library; expected output is `42`.

That container uses a read-only root filesystem, a private executable tmpfs work
area, no network, memory/swap/CPU/process bounds, dropped capabilities and
no-new-privileges. It has no host bind mounts, Docker socket or injected secrets.
The check cleans up its uniquely named container even if the Docker CLI times out.
These settings bound a trusted smoke check. They do not implement CPU-time,
whole-container wall-clock or output-limit enforcement for hostile code, and are
not evidence for all nine PA3 sandbox requirements.

The `judge-image` CI job builds and runs these image checks plus
`npm run test:docker-containers` and `npm run test:sandbox` on the existing PR,
main and pa3-tag triggers. This document records local verification only until a
real remote CI run exists.

The [sandbox contract](contract/sandbox.md) and policy/verdict/lifecycle core now
have unit coverage using a fake driver. That core defines fresh compilation and
per-test containers, output comparison, wall timers and cleanup ordering. The
Docker driver now streams source, executable bytes and testcase input through
bounded exec calls, without archive extraction or host execution. The trusted
helper monitors cgroup v2 CPU usage and applies process CPU/file/core limits;
host timers/output bounds and container cleanup operate independently. Only
confirmed OOM metadata is mapped to MLE; otherwise memory kills may be RE.
Linux cgroup v2 CPU accounting is required and missing accounting fails closed.
The bounded Docker CLI and
owned container control layer can now resolve images, create/start containers,
check ownership and verify removal, with real lifecycle tests.

Rebuild after helper changes: worker startup runs `leetkob-limit --probe` to
verify trusted helper availability and cgroup CPU accounting before claiming jobs.
Run `npm run test:attacks` and `npm run test:orphans` for the dedicated adversarial
and durable cleanup checks. They are included in the image CI job.
Run `npm run worker:dev` separately to consume queue jobs; the image alone does
not consume jobs. `npm run test:worker-docker` exercises that process end to end.
Hard rules and the separate Gemini semantic checker are now wired into the worker.
The image's comment-token mode prepares source without receiving a model key or
making a network request. `npm run test:source-preparation` checks physical lines,
raw/string literals, Unicode and spliced comments. TA queue integration,
publication, eval and public deployment remain future work.
