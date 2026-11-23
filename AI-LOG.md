# AI-LOG.md — CSC13114 LeeTKOB

## 2026-11-23 — Frontend UI enhancement and standalone login page

Tool: Antigravity.

Asked for: Separate the login page into an independent standalone route/page and redesign the frontend UI to be more polished and modern.

Kept: Existing authentication mechanisms (`AuthProvider`, bearer token session), role-based protections, and API endpoints.

Changed: Separated `/login` route from the main application shell (`App.tsx`) in `apps/frontend/src/app/router.tsx` into a standalone, full-page authentication card layout with subtle gradient decorations, password visibility toggle, and test email autofill chips. Upgraded the application shell with modernized sidebar navigation, icons, brand badge, and user session profile card. Redesigned `HomePage.tsx`, `LabsPage.tsx`, `FeaturePage.tsx`, and `global.css` with a cohesive, modern academic engineering theme, custom typography, step cards, and responsive styling.

Rejected: Hardcoded passwords in source code.

Validation: `npm run lint`, `npm run format:check`, `npm run typecheck`, and `npm run build:frontend` all passed cleanly.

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

Tool: Codex.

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

Tool: Codex.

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

Tool: Codex.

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

Tool: Codex.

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

## 2026-11-23 — Database sessions, seed accounts and login-to-lab UI

Tool: Codex.

Asked for: Implement real login/logout, seed one admin/two TAs/two students in two
classes, connect authentication to existing APIs, and add frontend login/lab
creation with tests.

Kept: Existing Bearer contracts and create-lab/PA2 assertions, SQL transaction
checks and the Node test runner. No new npm dependencies or TypeScript upgrade.
The existing demo-ta token remains opt-in and review-only; normal authentication
now resolves PostgreSQL sessions asynchronously.

Changed: Added login/me/logout routes, validation/controllers, scrypt password
hashing (N=32768, r=8, p=3), random 256-bit tokens, SHA-256 token storage, exclusive
one-hour expiry and revocation. Each authenticated request reads current role and
memberships. Login performs a dummy hash check for missing users, rejects a hash
changed during verification, and has a bounded per-process/IP rate limiter before
password work. Shared bounded UTF-8 JSON parsing retains lab authorization order.

Added migration 002_auth_sessions.sql without editing applied migration 001.
Migration tests now verify both applied files and copy both into isolated
fixtures; the deliberately failing temporary probe is numbered 003. Expected
rollback/checksum assertions remain intact.

Added explicit db:seed and transactional seed logic. Generated five passwords in
ignored .secrets/test-accounts.json, seeded two classes locally, and re-ran without
password rotation. Existing conflicting users/classes cause rollback rather than
account takeover. Generated passwords/tokens are not committed, printed or used
as static fixtures. Real session/seed tests run only in random temporary databases.

Frontend now has memory-only AuthProvider, login/logout, role-aware lab creation,
editable constraints/tests and a committed-result view. Refresh requires login;
no localStorage/sessionStorage token persistence. Added auth contract and updated
architecture/setup documentation. Registration/reset/refresh tokens and the
submission/judge/model/publishing pipeline are not implemented in this step.

Corrections: A new auth test helper incorrectly replaced explicit null payloads
with valid login input through null-coalescing. Fixed fixture construction to
send the requested null and kept its expected 400. This was a fixture bug, not a
reason to loosen validation. Browser screenshot full-page capture failed; the
documented viewport screenshot alternative succeeded.

Validation: lint, format:check, both typechecks and builds passed. All 244
HTTP/unit tests passed (13 new auth cases); all 28 PostgreSQL integration cases
passed. Verified password hashes, seed idempotence/conflict rollback, hashed
session storage, exact expiry, persisted revocation/API restart, fresh roles and
memberships, TA class isolation and student/admin rejection. No live model calls.

Browser QA used owned local ports 3300/5174 to leave the user's existing dev
servers undisturbed: logged in as seeded TA1, created one synthetic lab in
class-pa3-a through the actual form/API/PostgreSQL path, observed success, then
logged out and observed access return to the login prompt. Passwords were loaded
into tool memory and not printed. Saved a credential-free screenshot at
docs/evidence/pa3-local-login-create-lab.jpg. This is LOCAL evidence, not a public
deployment/CI claim. Temporary preview servers were stopped; the user's servers
were not restarted or stopped. No commits, pushes, tags or VPS changes.

Rejected: No separate proposal rejected. No required checks were bypassed and no
test/eval expectations were loosened.

## 2026-11-23 — Group completed auth/UI work into commits

Tool: Codex.

Asked for: Commit this completed work by file/function group, and commit future
implementation parts as they are completed rather than only at the end.

Kept: The previously validated implementation and tests. No history or timestamps
were rewritten. All private seed passwords, database secrets and build artifacts
remain untracked.

Changed: Organized the completed changes as session schema/migration coverage,
backend auth and contract tests, seed plus real database auth coverage, frontend
auth/session handling, lab-creation UI/local screenshot, and documentation. Staged
only the migration-related integration changes with the schema commit, then the
remaining integration coverage with its seed implementation. Added the user's
incremental-commit preference to AGENTS.md for future work.

This grouping happened AFTER implementation and final validation. It is for
reviewability and must not be claimed as incremental or tests-first development
evidence. Future tasks should commit at actual implementation/test checkpoints.

Rejected: Rewriting old commits, inventing development chronology, pushing or
tagging in this step. No runtime behavior or test expectations were changed.

## 2026-11-23 — Simplify tool attribution

Tool: Codex.

Asked for: Use only Codex in the Tool field for Codex contributions.

Changed: Simplified those Tool fields and recorded the convention in AGENTS.md.

Kept: Existing attribution to other assistants and the user's current edits.

## 2026-11-23 — Student submissions and durable judge queue

Tool: Codex.

Asked for: Implement student submission -> database persistence -> queue in the
existing repository, committing each completed part during implementation.

Kept: Node 22/TypeScript/Express 5, modular backend and feature-based frontend,
existing auth/lab/review contracts and tests, private tests and model output kept
away from students. The user's existing uncommitted AI-LOG deletion remains in
the working tree and is not staged as part of this task.

Changed: Read PA#3.pdf, Spec.pdf and FAQ-02/03/05/08. Committed the intake contract
first (c3d0862). Wrote and ran submission contract tests before implementation;
the first run failed because the new module did not exist. Added strict source
validation, student-only POST/own receipt GET, safe errors and an injectable
store, then committed them with the 34 passing contract cases (f925f7f).

Added migration 003 for original source submissions and unique durable judge
jobs, transactional inserts, fresh database role/membership/window checks with
shared locks, latest-attempt ordering and queued-job indexes. Added real database
coverage in the same implementation part, ran it successfully and committed
1600e95 before starting the frontend. Existing migration expectations now require
three exact migration names/checksums; the synthetic failure probe moved to 004
to avoid colliding with the new migration. No previous assertion was weakened.

Connected the student form, UTF-8 file input and source byte counter, safe queued
receipt/lookup, TA sharing link, role-based login routing and return-to-submission
navigation. Committed this after UI/build checks (a8e18a2). No POST auto-retries
are made because a successful repeated request represents a new attempt.

Corrections: String.isWellFormed is available in Node 22 but absent from the
project's TypeScript library target. Typecheck caught this; replaced it with a
Unicode-aware lone-surrogate check rather than changing the target. The browser
walkthrough exposed that student login still navigated to the TA lab page; fixed
routing and preserved the linked lab through login. Root npm argument forwarding
started an incorrect temporary Vite root; stopped that owned process and started
Vite directly from the frontend workspace on the intended isolated port.

Validation: All 278 HTTP/unit tests passed, including 34 submission cases. All
38 PostgreSQL integration tests passed: atomic rollback on a forced job-insert
failure, exact source persistence across API/pool recreation, one job per attempt,
opening/deadline boundaries, fresh access checks and real lock-contention tests,
concurrent resubmissions, cross-student receipt denial, and actual TA login -> lab
creation -> student login -> submission without manual database edits. Lint,
format check, both typechecks and backend/frontend builds passed locally.

Applied migration 003 to the existing local development database. Browser QA on
owned ports 3301/5175 created one synthetic lab via TA1's form and one queued
submission via student1's form. The submission link survived the login transition.
Saved docs/evidence/pa3-local-submission-queued.jpg without passwords/tokens.
Credentials were read only into tool memory, never printed or committed. Stopped
the temporary preview processes after verification. Evidence is local only;
there is no claim of a remote CI run or public deployment.

Rejected: Direct compilation/execution/model calls in request handlers, an
in-memory queue, exposing private tests/constraint verdicts/grades in receipts,
automatic POST retries, and claiming that queue intake proves sandbox safety or
exactly-once worker recovery. Worker entry point, claim/retry/lease processing,
sandbox and judge-result storage remain pending. No push, tag or VPS action.

## 2026-11-23 — Remove per-module README files

Tool: Codex.

Asked for: Check whether the assignment requires one README per module and remove
them if not required.

Changed: Checked all README references in PA#3.pdf and Spec.pdf. They require
repository-level checker/build/check instructions and model/cost documentation,
not per-module READMEs. Removed eight internal backend module/boundary README
files and updated the central architecture map to mark empty future directories
as planned. No active references to those deleted files were found.

Kept: Root README, API contracts, central architecture/setup documents and the
user's existing unstaged AI-LOG deletion. Runtime code and tests are unchanged.

Rejected: Removing the root README, changing published eval material or creating
placeholder files solely to keep empty module directories tracked.

Validation: Prettier checks for AI-LOG.md and docs/architecture.md; git diff check.
No runtime tests rerun for this documentation-only removal.

## 2026-11-23 — Worker queue claims, leases and recovery

Tool: Codex.

Asked for: Implement the next worker step. Clarified scope: contract/tests and
worker job claiming/recovery now; the sandbox is a later task. Commit smaller
parts while implementing, not after every layer is complete.

Kept: Existing intake/auth/review APIs and student receipt fields, root README
and centralized docs, no module READMEs, no real model calls. The existing user
edit deleting an older AI-LOG entry remains unstaged and is not included here.

Changed: Committed the worker contract and incremental-commit rule first
(048788a). Wrote result-contract tests before validation; the initial run failed
with module-not-found, then all 20 cases passed with the implementation (c5b3e5d).
Added claim tokens, leases, available-at retry scheduling, fixed failure codes,
three-attempt limits, and a unique internal judge result per job/submission in
migration 004. PostgreSQL claims use SKIP LOCKED and short transactions; judging
runs outside transactions. The store validates results from database test
positions and commits result/status together. Repository plus real database tests
landed separately (3587d30).

Wrote orchestrator tests before implementation (initial module-not-found), then
implemented abortable polling, heartbeat renewal, deadline cancellation, safe
retry reasons and stale-result discard (dd85cbd). Added real child-process
kill/restart and graceful cancellation tests, plus late result and post-deadline
ordering checks, in a later test commit (9e6f1cb). A fake judge exists only in an
integration fixture which rejects connections outside random disposable local
test databases. Production has no fake judge or worker CLI.

Corrections: Reviewed the single-statement renewal/failure updates and found that
expiry must be checked after waiting for a row lock. Changed those operations to
lock first and then recheck the token/status/current database time; added genuine
lock-contention tests for renew/fail/complete. The first combined database run
passed test assertions but teardown emitted a late connection-termination error.
Replaced forced DROP DATABASE after pool shutdown with normal DROP DATABASE,
which does not force-kill closing connections and still fails on leaked live
connections; the subsequent complete suites passed. Removed an unused integration
import caught by ESLint. No test assertion, eval case or label was loosened.

Validation: All 320 unit/HTTP tests and 53 PostgreSQL integration tests passed,
including 20 worker result cases, 22 orchestrator cases and 15 worker database
cases. Verified concurrent/disjoint claims, locked-row skipping, lease renewal,
expiry, stale owner fencing, transactional rollback, safe retry limits, terminal
cleanup, fresh-pool recovery, killed/restarted worker processes and one effective
stored result. Unit/integration runs use fake judges and never execute C++.
Lint, format check, both workspace typechecks and both builds passed. Existing CI
commands automatically include these tests; no remote CI run is claimed.
Applied migration 004 to local development PostgreSQL. No development job was
claimed or marked judged by the fake adapter. No VPS/deployment/push/tag action.

Rejected: Direct judging in HTTP handlers, host execution of submitted C++, fake
production Accepted results, logging source/test data/claim tokens/raw errors,
reviving an expired lease, unbounded retries, and treating queue recovery tests
as proof of the nine sandbox minimums. Next work: production sandbox judge adapter
and separate worker CLI, then student-safe judge-result delivery. Model checking
and TA-review result integration remain later steps.

## 2026-11-23 — C++17 compiler image only

Tool: Codex.

Asked for: Implement the next sandbox step one part at a time, starting only
with the Docker image used to compile/judge C++.

Kept: Existing worker/queue behavior and student APIs. No production runner,
worker CLI, sandbox judge adapter or attack-test coverage is claimed by this
image step. No per-module README files were added. The user's existing unstaged
AI-LOG deletion remains separate from this commit.

Changed: Pulled the official Debian Bookworm slim image and pinned the observed
base digest in docker/judge/Dockerfile. Installed g++ without recommended
packages, removed APT index files and configured UID/GID 65532 with a private
/work directory and no login shell/home. The default command only prints the
compiler version. Build context is docker/judge only, with an allowlist
.dockerignore and no COPY of repository/submission/credential files.

Added judge:build and test:judge-image commands plus two Node-runner Docker smoke
tests. Committed image and checks together after local build/smoke/lint passed
(ae7d0d7), before adding CI/docs. Added a separate judge-image CI job to build and
repeat those smoke checks on existing triggers. Documented build instructions,
actual scope, base-digest vs package reproducibility limits and future runner
work in docs/judge-image.md and the root README.

Validation: Built leetkob-judge:cpp17 locally with g++ 12.2.0
(Debian 12.2.0-14+deb12u1). Both Docker smoke tests passed: default non-root user,
workdir/config/expected environment, and synthetic C++17 compilation plus execution
inside the container, producing exactly 42 followed by a newline. The test uses
no network, no host mounts/env files, a read-only root, private tmpfs workdir,
memory/swap/CPU/process bounds, dropped capabilities and no-new-privileges.
The uniquely named test container was removed; no smoke containers remain.
Lint, format:check, both workspace typechecks and all 320 unit/HTTP tests passed.
Database tests were not rerun because no DB/worker/runtime code changed. No
remote CI run, push/tag, VPS change or image-registry publication was performed.

Corrections: No failing test or source correction was required in this step.
The build emitted a nonfatal warning that UID 65532 is above Debian's default
interactive-user range; the configured numeric user compiled and ran correctly.
Documented this rather than implying a root/default interactive account.

Rejected: A root-default compiler image, copying the entire repository into the
build, putting keys or DB credentials in the image, running student C++ on the
host, connecting a fake production judge, and claiming the smoke settings prove
all nine sandbox requirements. Next step remains the bounded sandbox runner,
whole-container cancellation/timeouts and independent attack submissions in CI.

## 2026-11-23 — Sandbox contract, policy and lifecycle core

Tool: Codex.

Asked for: Execute the next small sandbox-runner step after the compiler image.
Scoped this part to the contract and testable policy/verdict/lifecycle core,
before implementing real Docker calls or production worker wiring.

Kept: Existing compiler image, worker queue, database, frontend and API contracts.
No per-module README, live model call, host C++ execution or production fake judge
was introduced. The user's existing unstaged AI-LOG deletion is preserved and
not included in this task's commits.

Changed: Committed docs/contract/sandbox.md first (f153d98), defining fresh
compilation/per-test containers, fixed runtime policy, expected-output secrecy,
byte-token comparison, trusted stop causes and whole-container cleanup semantics.
Wrote policy/verdict tests and ran them before implementation; the initial run
failed with module-not-found. Added types, immutable image-ID policy, fixed safe
Docker create arguments, bounded compiler/runtime settings and verdict helpers.
Committed those with all 37 passing tests (5a369b7).

Wrote lifecycle tests before implementation (initial module-not-found), then
implemented createSandboxJudge with an explicitly injected SandboxDriver, stage
wall timers, abort propagation, finally-remove cleanup, source/test validation,
bounded executable transfer contract, fresh test containers and worker-compatible
results. All 23 lifecycle cases passed; committed separately (d6db275). Expected
output remains in trusted comparison code and is not passed to the fake execution
driver. Documented the exact implementation boundary centrally.

Decisions: Compare output by ASCII-whitespace-delimited byte tokens without
numeric coercion, Unicode normalization or invalid-UTF-8 replacement. This is a
team comparator policy, not an assignment quote. Treat exit 137 as RE unless the
future driver confirms memory exhaustion. Distinguish process/resource failures
(CE/RE/TLE/MLE) from malformed observations/driver/cleanup failures (infrastructure
errors for worker retry). External cancellation rejects rather than returning a
student verdict. CPU scheduling quota in Docker flags is not CPU-time enforcement.

Validation: 60 new sandbox core tests passed. Lint, format:check, both workspace
typechecks and both builds passed. The initial complete run had 379/380 passing;
the single failing case's details were not retained in the truncated tool output,
so its root cause is unconfirmed. No code or assertion was changed to hide it.
A complete spec-reporter rerun passed 380/380, followed by another npm run test
which also passed 380/380; the latter full log was saved in a local OS temp file.
No eval data, labels or prior tests were changed. Database/Docker smoke suites
were not rerun because this part changes neither database nor image/driver code.

Corrections: No expectation was loosened after the initial expected missing-module
runs. Recorded the unexplained first full-suite failure rather than claiming every
run passed or claiming a diagnosed/fixed cause.

Rejected: Shell interpolation of source/tests, mutable runtime image tags, host
mounts/socket/env forwarding, reusing test containers, exposing expected output,
inferring OOM from exit 137 alone, returning success after cleanup failure, and
claiming fake-driver unit tests prove real isolation. Real Docker command/stream
handling, CPU/memory/process/output enforcement, nine attack submissions and
production worker CLI remain next steps. No push/tag, paid call or VPS change.
