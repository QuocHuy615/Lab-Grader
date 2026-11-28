# Assistant rules

## Resuming in a new chat

- Read [HANDOFF.md](HANDOFF.md), then the original brief, PA3 rubric and full FAQ referenced there. The handoff is a dated snapshot, not a replacement for the specifications or current code.
- Never use `codex` in branch names. Preserve the current checkout and unrelated working changes.
- Do not create screenshots or evidence images unless the user explicitly requests them.
- Do not create per-module README files; keep documentation in the existing central docs.

## Stack

- Use Node.js 22, TypeScript, Express 5 and the Node test runner. PA2 covers the TA review queue endpoint.

## Commands

- Install with `npm ci`. Run `npm run lint`, `npm run format:check`, `npm run typecheck` and `npm run test` locally and in CI.
- Check dependency peer ranges before upgrading TypeScript. The original ESLint install failed with `ERESOLVE` on TypeScript 7. See the [quality-check setup log](AI-LOG.md#2026-11-05--quality-checks-and-ci).

## Conventions

- For Codex contributions in AI-LOG.md, write only `Tool: Codex.` in the Tool field.
- Keep AI-LOG.md focused on technical contributions, corrections and validation. Omit Git workflow narratives, revision identifiers and entries solely about committing changes.
- Do not log conversational Q&A, API-key checks or ad hoc live-model smoke requests in AI-LOG.md. Record implementation changes, fixes and their technical tests instead.
- Commit each logical implementation part with its relevant tests as work progresses, rather than waiting for the entire task. Do not push or create submission tags unless requested.
- Within an endpoint or worker feature, commit smaller completed parts (contract/tests, types/validation, repository, orchestration/wiring) as they are implemented; do not wait for every layer to be finished.
- Follow the [endpoint contract](docs/contract/review-queue.md). Verify role and class ownership before returning review data.
- Verify the PR base is `main` before recording merge-gate evidence. The first experiment ran on a PR targeting the setup branch. See the [CI evidence log](AI-LOG.md#2026-11-09--ci-failure-and-repair-evidence).
- Record real assistant contributions, corrections and rejected proposals in [AI-LOG.md](AI-LOG.md). Follow [PERMISSIONS.md](PERMISSIONS.md).

## Never

- Keep credentials out of Git, test fixtures and the C++ execution sandbox.
- Keep unit tests free of live model calls.
- Never edit tests, eval data or labels just to make a check pass. Never bypass required checks or invent evidence.
