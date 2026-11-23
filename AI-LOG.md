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

## 2026-11-21 — Transactional lab creation repository

Tool: Codex and the Postgres best-practices skill; PostgreSQL locking docs.

Asked for: Implement step 3, creating a lab in one transaction.

Kept: The user's two-import repository stub, moved from `db/lab-repository.ts`
to `src/db/lab-repository.ts` so it is compiled with the application. Used the
existing transaction helper, schema, app database role and HTTP contract without
changing HTTP expectations or applied migrations.

Changed: Added typed validated input/public output and `LabCreationError`.
Creation locks the class, user role and class membership, then inserts the lab,
ordered constraints and exact private test text on the same client. Deductions
are stored as integer hundredths, with a defensive check against silent rounding.
The optional server clock supports deterministic tests. The returned public
object is delivered only after commit; failures roll back all inserts.

Rejected: Trusting a role/class list from the caller instead of rechecking the
database, using a key-share lock for the mutable user role, or swallowing SQL
failures and leaving partially created data. The repository assumes validated
request data; authentication, full HTTP validation and endpoint wiring remain
pending.

Validation: All 19 PostgreSQL integration tests passed (12 new repository cases).
Tests cover authorized creation, private stored data/order, exact 0.29 deduction
conversion, SQL-looking input, repeated calls, denied roles/membership, rollback
on later insert failures and valid retry. Concurrent tests observe actual
blocking with `pg_blocking_pids`, commit membership/role revocation or class
deletion, and verify creation rejects without writes. Lint and typecheck passed.
The existing full HTTP/unit suite remains 48 passed / 182 failed because the
route is not implemented, with no skips. Repository format check still reports
12 existing files; changed files pass formatting separately. No commits, pushes,
tags or VPS changes were made in this step.

## 2026-11-21 — Frontend and modular backend workspaces

Tool: Codex; official npm workspace, Express routing and Vite documentation.

Asked for: Reorganize the project into frontend/backend apps and organize the
backend by business modules.

Kept: Express 5, Node.js 22, TypeScript, all HTTP expectations, SQL migrations,
generated local secrets and the existing database. The transactional repository
and 12 repository tests were already present as uncommitted work; they were
preserved when moving the backend. No prior commits were rewritten.

Changed: Added `apps/backend` and `apps/frontend` npm workspaces sharing the root
lockfile and quality commands. Split review queue routing, controller, validation,
service and in-memory repository into `modules/reviews`; moved authentication to
`modules/auth`, transactional lab creation/types to `modules/labs`, and HTTP error
handling to `shared/http`. Added documented boundaries for pending classes,
submissions, worker, judge and checker behavior. Moved backend tests with their
application and updated source/startup/migration paths without loosening asserts.

Added a React/TypeScript/Vite frontend with feature directories, browser routing,
a reusable page scaffold and public review API adapter. Pages explicitly state
that login/submission/review workflows are pending. Checked package peer ranges;
kept TypeScript 6 and selected React plugin 5.2.0 with Vite 8.3.8. The workspace
requires Node 22.12+ within Node 22. Root-relative environment and migration paths
work in both source and compiled layouts. Added frontend import boundaries to
ESLint and a CI job building both apps. See [architecture](docs/architecture.md).

Rejected: Importing SQL/backend modules into browser code, exposing root secrets
as frontend configuration, changing endpoint URLs for the frontend proxy, adding
empty runtime controllers/services to claim functionality, or disabling the red
create-lab tests. No production deployment, external messages or model calls.

Validation: `npm ci`, lint, both typechecks and both production builds passed.
All 19 real database tests passed; root `db:check` and `db:migrate` worked after
relocation without schema changes. All 43 existing PA2 contract/startup tests
passed separately. Full HTTP suite remains 48 passed / 182 failed, zero skips,
matching its baseline before the refactor. A temporary smoke run verified frontend
HTML, SPA route fallback and the `/api` proxy to the compiled backend's synthetic
review endpoint; the test servers were stopped afterward. Format check reports
only three pre-existing root files (`AGENTS.md`, `PA2.md`, `PERMISSIONS.md`);
all changed source/config/documentation files pass formatting separately. No
commits, pushes, tags, remote CI results or VPS changes are claimed.

## 2026-11-21 — Commit the workspace restructuring

Tool: Codex.

Asked for: Commit the current frontend/backend restructuring.

Kept: Previously recorded local validation and all test expectations. The commit
also includes the transactional lab repository and integration cases that were
uncommitted before the move; it is not a pure file-renaming commit.

Changed: Recorded the workspace structure, modular backend, frontend scaffold,
updated paths/tooling and documentation together on `feature/pa3-foundation`.

Rejected: Including generated secrets, environment values, dependencies or build
artifacts; claiming all HTTP tests pass; pushing or tagging the submission.

## 2026-11-23 — Persistent create-lab HTTP endpoint

Tool: Codex, Express body-parser documentation and the Postgres best-practices
skill.

Asked for: Implement the create-lab HTTP API with validation, modular layers,
PostgreSQL persistence and tests.

Kept: The public create-lab contract, PA2 endpoint behavior, SQL migrations and
the existing transaction/row-lock implementation. All original HTTP assertions
were preserved; only fixture setup was adapted to the implemented LabStore
injection point with synthetic database user IDs and a test-only store. Added
one malformed-UTF-8 case rather than relaxing existing cases.

Changed: Added lab router, strict validation, controller and service. Method and
authentication checks precede parameter decoding; class/role/membership preflight
precedes the bounded JSON parser. Unknown fields, invalid calendar timestamps,
non-integer execution limits, non-hundredth deductions, Unicode lengths, UTF-8
byte limits, total test-data size and deadline ordering are validated. Malformed
UTF-8 is rejected without silent replacement. Added safe 413/415 Problem Details
and route-specific Allow headers without changing PA2's defaults.

Added PostgreSQL LabStore preflight and connected DATABASE_URL in the HTTP entry
point, loading ignored root database configuration. Final creation still rechecks
authorization inside the existing transaction. Stable actor IDs are supplied by
server authentication; no actor/role/class permissions are accepted from bodies.
Production login/expiry and seed accounts remain pending. demo-ta remains the
existing synthetic PA2 review credential and cannot create real database labs.

Added five real PostgreSQL HTTP integration cases for stored private test data,
API/pool recreation, rejected requests without writes, revocation/deletion after
preflight, and sanitized insert failure with complete rollback. Fault injection
is limited to the randomly created test database; no shared/live data is edited.

Corrections: npm ci initially failed because local backend and frontend dev
servers held native esbuild/rolldown files on Windows. Identified their exact
repo-specific processes, notified the user and stopped only those local servers;
npm ci then passed. The servers were not automatically restarted with potentially
different inherited environment. Normalized CRLF to LF in three existing root
Markdown files without changing their contents; the repository format check now
passes. Updated current documentation to remove pending/red endpoint claims.

Rejected: None requiring a separate proposal. No test expectations, eval cases,
labels or required checks were weakened or bypassed. No live model calls.

Validation: npm ci, lint, format:check, typecheck and both app builds passed.
All 231 HTTP/unit tests passed (188 create-lab cases plus 43 PA2 cases), with zero
failures/skips. All 24 real PostgreSQL integration tests passed. No commits,
pushes, tags, remote CI results or VPS deployment are claimed in this step.

## 2026-11-23 — Commit the create-lab API

Tool: Codex.

Asked for: Commit the completed persistent create-lab API.

Kept: The previously validated implementation, unchanged original HTTP assertions,
new PostgreSQL HTTP integration coverage and updated documentation.

Changed: Prepared the API, tests and evidence as one commit on
`feature/pa3-foundation`. No additional runtime behavior was changed during this
commit step.

Rejected: Including ignored credentials or generated artifacts, pushing changes
or creating the final submission tag.
