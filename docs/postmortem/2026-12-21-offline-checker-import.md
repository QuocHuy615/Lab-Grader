# Offline checker startup failure in CI

## Summary

The first sandbox phase timing change caused the offline checker container to
fail on startup. CI blocked the candidate. The repair kept the timing hook in
the shared judge driver and supplied the telemetry implementation from the
production worker.

## Impact

One PA5 candidate and the offline-checker job on PR #18 were affected. The
failure was visible for about six minutes, from 09:39 to 09:44:54 UTC+07 on
21 December. The candidate had not reached production. No student marks changed
and no production submissions were affected.

## Timeline

| Time on 21 December 2026 (UTC+07) | Event and evidence                                                                                                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 09:35:27                          | The phase timing change introduced the runtime telemetry import. [Original change](https://github.com/QuocHuy615/Lab-Grader/commit/c8a616a54dde7821d286111c5d2ddedc6bf5137c)                   |
| 09:39:09                          | The offline checker could not import `@opentelemetry/api`. The build step had passed. [Failed checker job](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50715376401/job/156495202946) |
| 09:41:15                          | The repair moved telemetry configuration to the worker. [Fix](https://github.com/QuocHuy615/Lab-Grader/commit/3adb5dd5d761c842118233969037c22b8108386e)                                        |
| 09:44:54                          | The offline checker tests finished successfully on the repaired candidate. [Passing checker job](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50715992315/job/156497173529)           |
| 09:51:52                          | The repaired candidate was merged after CI passed. [PR #18](https://github.com/QuocHuy615/Lab-Grader/pull/18)                                                                                  |

## Detection

The checker test failed less than four minutes after the change was committed.
The job log reported `ERR_MODULE_NOT_FOUND` when Node loaded
`submission-telemetry.js`. The production SLO alert watches accepted
submissions and could not see this pre-deployment failure. The checker job is
the relevant check.

## Root cause

The shared Docker driver imported the submission telemetry module, so loading
the driver also loaded its OpenTelemetry dependency. The offline checker ships
the driver but uses a smaller runtime without that package. CI could build the
image because the build stage had the full dependencies. Running the image
exercised the smaller runtime and exposed the missing package. The import is in
the [original change](https://github.com/QuocHuy615/Lab-Grader/commit/c8a616a54dde7821d286111c5d2ddedc6bf5137c),
and the missing module appears in the [job log](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50715376401/job/156495202946).

## Fix

The Docker driver and container manager accept an optional timing function.
Their default runs the operation without telemetry. The production worker
passes its telemetry function. This preserves the offline checker dependency
boundary and keeps the timing spans for the deployed worker. The
[repair CI](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50715992315)
passed both the offline checker and the real worker Docker tests.

## Follow-up

| Action                                                                                   | Owner                   | Status                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep the runtime dependency boundary when adding judge timings.                          | Judge worker maintainer | Done in the [repair](https://github.com/QuocHuy615/Lab-Grader/commit/3adb5dd5d761c842118233969037c22b8108386e).                                                                                     |
| Exercise the packaged runtime and verify the real worker still emits correlated timings. | CI maintainer           | Done. [Offline runtime check](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50715992315/job/156497173529) and [worker timing assertions](../../apps/backend/integration/worker.docker.mjs). |
