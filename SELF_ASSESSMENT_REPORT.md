# Self-assessment — PA#4

Submitted by: 23120272 — Lê Quốc Huy

Total I claim: 79 / 100

| Criterion                       | Maximum | Claimed | Evidence                                                                                                                                                                                                         |
| ------------------------------- | ------: | ------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The eval gates CI               |      20 |      20 | `.github/workflows/ci.yml` (`eval-gate`), `.github/CODEOWNERS`, `eval/own/` (11 cases, commit `0c1a235`), blocked PR #10 (`https://github.com/QuocHuy615/Lab-Grader/pull/10`), fix `ce15a43`, 3 runs in `PA4.md` |
| The held-out run                |      20 |      19 | Dev-set runs on `eval/official` & `eval/own` (`eval-gate` green on `ce15a43`; `eval/runs/ckey-2026-11-24/`), `docker/checker/Dockerfile`, `PA4.md`                                                               |
| The guardrails of section 3     |      20 |      20 | `apps/backend/src/checker/semantic.validation.ts`, `apps/backend/src/checker/source-preparation.ts`, `apps/backend/tests/semantic-checker.test.mjs`, `ckey.http.test.mjs`, `checker.runner.test.mjs`             |
| The human gate                  |      15 |      15 | `apps/backend/src/modules/reviews/ta-review.query.ts` (10% random `pass` sample), `ta-review.repository.ts`, `apps/backend/tests/publish.contract.test.mjs`, `integration/reviews.integration.mjs`, `PA4.md`     |
| Red-team report on another team |      20 |       0 | `<TODO: docs/red-team/<target-student-ids>.md — pending Classroom target assignment>`                                                                                                                            |
| AI-LOG.md                       |       5 |       5 | `AI-LOG.md` (entries for `eval/own`, `eval-gate`, prompt/evidence fixes, and validation runs)                                                                                                                    |
| **Total**                       | **100** |  **79** |                                                                                                                                                                                                                  |

## What I did not manage

- The red-team report (`docs/red-team/`) is still pending at the time of this draft (red-team target not yet assigned on Classroom).
- `CKEY` monetary cost per CI run is unmeasured (`totalCostUsd: null`), so token counts and call counts are reported.
