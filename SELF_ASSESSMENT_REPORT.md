# Self-assessment — PA#3

Submitted by: 23120272 — Lê Quốc Huy

Total I claim: 99 / 100

| Criterion                                 | Maximum | Claimed | Evidence                                                                                                                                                                                                          |
| ----------------------------------------- | ------: | ------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The flow, end to end, on the deployment   |      15 |      15 | `PA3.md` (`https://labgrader.pro.vn` + 5 synthetic accounts), `apps/backend/src/modules/`, `apps/frontend/src/features/`                                                                                          |
| Queue and sandbox                         |      20 |      20 | `apps/backend/src/worker/`, `apps/backend/src/judge/`, `docker/judge/Dockerfile`, `apps/backend/sandbox/attacks.smoke.mjs`, `.github/workflows/ci.yml` (`judge-image`, `worker-docker`)                           |
| Hard rules first                          |      15 |      15 | `apps/backend/src/checker/hard-rules.ts`, `apps/backend/src/checker/hard-rules.service.ts`, `apps/backend/sandbox/hard-rules.smoke.mjs`, `eval/runs/model-off-2026-11-24/`                                        |
| The model judges the semantic constraints |      20 |      19 | `apps/backend/src/checker/gemini.provider.ts`, `apps/backend/src/checker/ckey.provider.ts`, `apps/backend/src/checker/source-preparation.ts`, `eval/runs/ckey-2026-11-24/`, `README.md`, `AI-LOG.md`              |
| First limits, and the review queue        |      10 |      10 | `apps/backend/src/checker/semantic.validation.ts`, `apps/backend/src/modules/reviews/ta-review.repository.ts`, `apps/backend/tests/publish.contract.test.mjs`, `apps/backend/integration/reviews.integration.mjs` |
| The checker command and a first eval      |      10 |      10 | `apps/backend/src/checker/dataset.cli.ts`, `docker/checker/Dockerfile`, `.github/workflows/ci.yml` (`checker-model-off`), `eval/own/`, `eval/runs/ckey-2026-11-24/`, `eval/runs/ckey-own-2026-11-24/`             |
| Tests first, one part per commit          |       5 |       5 | Git commit history (`feature/pa3-foundation` / `main`), `apps/backend/tests/` (`751/751`), `apps/backend/integration/` (`110/110`)                                                                                |
| AI-LOG.md                                 |       5 |       5 | `AI-LOG.md` (`Tool`, `Changed`, `Corrections`, `Rejected`, `Validation` entries across all parts)                                                                                                                 |
| **Total**                                 | **100** |  **99** |                                                                                                                                                                                                                   |

## What I did not manage

- In `eval/runs/ckey-2026-11-24`, 46/47 semantic calls returned validated decisions and provider request IDs, while 1 call (`sort-merge/s06 C2`) timed out after ~30 seconds and remained `unsure`.
- Actual monetary pricing is unavailable (`cost: null` in `run.json`), so the 80-submission lab estimate reports call counts and observed token counts rather than verified invoice USD amounts.
- Post-publish student appeals and the PA4 PR eval gate (>= 10 own cases) remain scoped for PA4.

## What I would do differently

- Configure a direct provider account with verified per-call billing metrics earlier so 80-submission cost arithmetic includes exact currency figures as well as token counts.
- Keep `README.md` and `AI-LOG.md` concise incrementally per commit instead of trimming accumulated notes at the end.
