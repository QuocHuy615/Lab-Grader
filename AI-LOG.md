# AI-LOG.md — CSC13114 LeeTKOB

## 2026-11-21 — PA3 create-lab contract

Tool: Codex.

Asked for: Generate the next API contract for PA3 using the existing repository.

Kept: PA2 Bearer authentication, server-resolved class ownership, Problem Details
and the existing review queue contract. Added the proposed
[create-lab contract](docs/contract/create-lab.md), including constraints,
private tests, execution limits, atomic persistence and a contract-test checklist.

Changed: Distinguished course requirements from team decisions about payload
limits, decimal deductions, opening schedules and retries. Marked the endpoint
and tests as pending rather than presenting documentation as working software.

Rejected: None in this contract-writing step. No model API calls, implementation,
commits or deployment actions were performed.

Validation: lint, typecheck and all 43 existing tests passed. Both edited Markdown
files pass Prettier. The repository-wide format check reports 16 existing files;
for example, `src/app.ts` has CRLF in the working tree and LF in HEAD, with
identical contents after newline normalization. Those files were not changed in
this documentation step.

## 2026-11-21 — Reset self-assessment for PA3

Tool: Codex.

Asked for: Remove the previous checkpoint assessment while keeping its format.

Kept: Submitter identity, criterion table and reflection sections.

Changed: Replaced PA2 criteria with the eight PA3 criteria and their maximum
marks. Cleared claimed marks, evidence and old reflections; the total is not yet
assessed.

Rejected: None. No completion claims or assessment scores were invented.

## 2026-11-21 — Create-lab HTTP contract tests before implementation

Tool: Codex.

Asked for: Write contract tests for the create-lab API.

Kept: The create-lab contract expectations and all existing PA2 tests. Added
`tests/create-lab.contract.test.mjs` using the Node test runner, the real Express
app and loopback HTTP. Covered creation, generated constraint IDs, defaults,
Unicode/byte boundaries, roles and ownership, validation, payload/media types,
error ordering, response privacy and repeated POST behavior. No live model or
external service is called.

Changed: Documented `classes` and `now` as proposed fixture injection points,
not existing application capabilities. Listed the remaining database integration
tests explicitly in the contract; persistence and rollback are not claimed based
on fake storage. An expired-looking unrecognized token is only evidence of
unknown-credential rejection, not implemented expiry handling.

Rejected: Skipping the tests or adding an implementation just to turn them green
in this tests-first step. No tests, eval data or labels were weakened.

Validation: lint and typecheck passed. The full test run contained 230 tests:
48 passed and 182 failed, with zero skipped/cancelled tests. All 43 pre-existing
PA2 tests still passed separately. The 187 new cases contain 182 failures because
the create-lab route is absent; the inspected valid-request case receives 404
instead of the required 201. Five new missing-resource/routing cases already
pass. The repository-wide format check still reports 15 existing files; changed
files are formatted separately. No endpoint implementation, commits or pushes
were performed.

## 2026-11-21 — Local PostgreSQL infrastructure and schema

Tool: Codex, Docker Desktop and the Postgres best-practices skill.

Asked for: Set up PostgreSQL in the existing repository without requiring
Supabase, with Compose and migrations that can also run on the rented Linux VPS.

Kept: Node.js 22, TypeScript and all HTTP contract assertions. Added Compose with
a named data volume, loopback-only port, healthcheck and resource/log limits;
generated ignored credentials; separate owner/app database roles; a connection
pool and transaction helper; a checksum-tracked migration runner; and the six
foundation tables. Added real PostgreSQL integration tests and a separate CI job
for them. CI now also listens for the future `pa3` tag.

Changed: Docker Desktop was installed but stopped, so Codex started it locally.
The setup guide distinguishes local initialization from deployment and explicitly
states that Express is not wired to the database yet. During review, adjusted
secret-file permissions so the PostgreSQL UID can read Compose file mounts on
Linux, while their host parent directory remains private. Existing configuration
is preserved, and missing secrets beside existing config cause init to fail
rather than generate replacement passwords.

Rejected: Using the administrative database role for API queries, publishing the
database port on all interfaces, treating an in-memory fixture as persistence
evidence, and changing/skipping the red create-lab tests. No VPS access, paid
provisioning, real student data or live model calls were involved.

Validation: `npm ci`, lint and typecheck passed. All seven real PostgreSQL
integration tests passed, including concurrent/idempotent migrations, app-role
restrictions, exact test-data storage, failed-transaction rollback, SQL bounds,
failed-migration rollback/retry and checksum protection. Locally applied
`001_lab_foundation.sql`, checked access with the app role, force-recreated the
database container with its volume retained, and confirmed schema/history still
exist. Re-running init preserved existing configuration. Generated config,
secrets and backup paths are ignored and untracked. Production dependencies had
zero findings in `npm audit --omit=dev`.

The full HTTP/unit test run remains 48 passed / 182 failed (230 total), with no
skipped/cancelled tests: the create-lab endpoint is still pending. The repository
format check reports 12 existing untouched files; changed files pass formatting
separately. No commits, pushes, tags, remote CI results or VPS deployment are
claimed. See [database setup](docs/database.md).

## 2026-11-21 — Commit the database changes by functional group

Tool: Codex.

Asked for: Commit the completed database changes in separate functional groups.

Kept: Existing implementation and validation results; no HTTP tests were changed
or skipped. Grouped the changes into Compose/bootstrap, SQL schema, Node database
tools with integration tests, CI, and documentation.

Changed: Organized already completed work into reviewable commits on
`feature/pa3-foundation`. This grouping happened after implementation and must
not be presented as evidence of incremental or tests-first development. Node
database tooling and its integration tests are committed together.

Rejected: Rewriting previous commits, claiming new CI evidence, committing local
credentials, pushing changes or creating the submission tag in this step.
