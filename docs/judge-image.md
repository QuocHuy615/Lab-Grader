# C++17 judge image — first sandbox step

The image provides a compiler and non-root work directory. It does not yet
implement a production runner, judge adapter or worker CLI. Do not use it directly
to run untrusted submissions. The nine sandbox attack tests remain a later step.

## Build and inspect locally

Use Docker Desktop with Linux containers on Windows, or Docker Engine on Linux.
From the repository root:

```powershell
npm run judge:build
npm run test:judge-image
```

The build command is equivalent to:

```sh
docker build --tag leetkob-judge:cpp17 docker/judge
```

The context is only `docker/judge`, with an allowlist `.dockerignore`. The image
does not copy source code, student submissions, tests, `.env`, database passwords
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
`npm run test:docker-containers` on the existing PR,
main and pa3-tag triggers. This document records local verification only until a
real remote CI run exists.

The [sandbox contract](contract/sandbox.md) and policy/verdict/lifecycle core now
have unit coverage using a fake driver. That core defines fresh compilation and
per-test containers, output comparison, wall timers and cleanup ordering; it does
not yet execute C++ through a production driver. The bounded Docker CLI and
owned container control layer can now resolve images, create/start containers,
check ownership and verify removal, with real lifecycle tests. CPU-time/output
enforcement and safe executable/test streams remain pending.

Next step: connect a Docker driver that supplies source/tests safely, enforces all nine
limits, destroys the complete container on timeout/cancellation, maps judge
verdicts and connects to the worker. The compiler image alone does not consume
queue jobs or produce production judge results.
