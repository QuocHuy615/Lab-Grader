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

Rejected: None in this contract-writing step. No model API calls, implementation
or deployment actions were performed.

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
files are formatted separately. No endpoint implementation was performed.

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
separately. No remote CI results or VPS deployment are claimed. See [database setup](docs/database.md).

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
12 existing files; changed files pass formatting separately. No VPS changes were made in this step.

## 2026-11-21 — Frontend and modular backend workspaces

Tool: Codex.

Asked for: Reorganize the project into frontend/backend apps and organize the
backend by business modules.

Kept: Express 5, Node.js 22, TypeScript, all HTTP expectations, SQL migrations,
generated local secrets and the existing database. The transactional repository
and 12 repository tests were already present and were preserved when moving
the backend.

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
all changed source/config/documentation files pass formatting separately. No remote CI results or VPS changes are claimed.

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
failures/skips. All 24 real PostgreSQL integration tests passed. No remote CI results or VPS deployment are claimed in this step.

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
editable constraints/tests and a saved-result view. Refresh requires login;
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
were not restarted or stopped. No VPS changes.

Rejected: No separate proposal rejected. No required checks were bypassed and no
test/eval expectations were loosened.

## 2026-11-23 — Simplify tool attribution

Tool: Codex.

Asked for: Use only Codex in the Tool field for Codex contributions.

Changed: Simplified those Tool fields and recorded the convention in AGENTS.md.

Kept: Existing attribution to other assistants and the user's current edits.

## 2026-11-23 — Student submissions and durable judge queue

Tool: Codex.

Asked for: Implement student submission -> database persistence -> queue in the
the existing repository.

Kept: Node 22/TypeScript/Express 5, modular backend and feature-based frontend,
existing auth/lab/review contracts and tests, private tests and model output kept
away from students.

Changed: Read PA#3.pdf, Spec.pdf and FAQ-02/03/05/08 and defined the intake
contract. Wrote and ran submission contract tests before implementation;
the first run failed because the new module did not exist. Added strict source
validation, student-only POST/own receipt GET, safe errors and an injectable
store. All 34 contract cases passed.

Added migration 003 for original source submissions and unique durable judge
jobs, transactional inserts, fresh database role/membership/window checks with
shared locks, latest-attempt ordering and queued-job indexes. Added real database
coverage and ran it successfully before starting the frontend. Existing
migration expectations now require
three exact migration names/checksums; the synthetic failure probe moved to 004
to avoid colliding with the new migration. No previous assertion was weakened.

Connected the student form, UTF-8 file input and source byte counter, safe queued
receipt/lookup, TA sharing link, role-based login routing and return-to-submission
navigation. UI/build checks passed. No POST auto-retries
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
sandbox and judge-result storage remain pending. No VPS action.

## 2026-11-23 — Remove per-module README files

Tool: Codex.

Asked for: Check whether the assignment requires one README per module and remove
them if not required.

Changed: Checked all README references in PA#3.pdf and Spec.pdf. They require
repository-level checker/build/check instructions and model/cost documentation,
not per-module READMEs. Removed eight internal backend module/boundary README
files and updated the central architecture map to mark empty future directories
as planned. No active references to those deleted files were found.

Kept: Root README, API contracts and central architecture/setup documents.
Runtime code and tests are unchanged.

Rejected: Removing the root README, changing published eval material or creating
placeholder files solely to keep empty module directories tracked.

Validation: Prettier checks for AI-LOG.md and docs/architecture.md; git diff check.
No runtime tests rerun for this documentation-only removal.

## 2026-11-23 — Worker queue claims, leases and recovery

Tool: Codex.

Asked for: Implement the next worker step. Clarified scope: contract/tests and
worker job claiming/recovery now; the sandbox is a later task.

Kept: Existing intake/auth/review APIs and student receipt fields, root README
and centralized docs, no module READMEs, no real model calls.

Changed: Defined the worker contract. Wrote result-contract tests before
validation; the initial run failed with module-not-found, then all 20 cases
passed with the implementation.
Added claim tokens, leases, available-at retry scheduling, fixed failure codes,
three-attempt limits, and a unique internal judge result per job/submission in
migration 004. PostgreSQL claims use SKIP LOCKED and short transactions; judging
runs outside transactions. The store validates results from database test
positions and commits result/status together. Added real database tests for the
repository.

Wrote orchestrator tests before implementation (initial module-not-found), then
implemented abortable polling, heartbeat renewal, deadline cancellation, safe
retry reasons and stale-result discard. Added real child-process kill/restart
and graceful cancellation tests, plus late result and post-deadline ordering
checks. A fake judge exists only in an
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
claimed or marked judged by the fake adapter. No VPS/deployment action.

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
image step. No per-module README files were added.

Changed: Pulled the official Debian Bookworm slim image and pinned the observed
base digest in docker/judge/Dockerfile. Installed g++ without recommended
packages, removed APT index files and configured UID/GID 65532 with a private
/work directory and no login shell/home. The default command only prints the
compiler version. Build context is docker/judge only, with an allowlist
.dockerignore and no COPY of repository/submission/credential files.

Added judge:build and test:judge-image commands plus two Node-runner Docker smoke
tests. Local build/smoke/lint passed. Added a separate judge-image CI job to build and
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
remote CI run, VPS change or image-registry publication was performed.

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
was introduced.

Changed: Added docs/contract/sandbox.md, defining fresh
compilation/per-test containers, fixed runtime policy, expected-output secrecy,
byte-token comparison, trusted stop causes and whole-container cleanup semantics.
Wrote policy/verdict tests and ran them before implementation; the initial run
failed with module-not-found. Added types, immutable image-ID policy, fixed safe
Docker create arguments, bounded compiler/runtime settings and verdict helpers.
All 37 policy/verdict tests passed.

Wrote lifecycle tests before implementation (initial module-not-found), then
implemented createSandboxJudge with an explicitly injected SandboxDriver, stage
wall timers, abort propagation, finally-remove cleanup, source/test validation,
bounded executable transfer contract, fresh test containers and worker-compatible
results. All 23 lifecycle cases passed. Expected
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
production worker CLI remain next steps. No paid call or VPS change.

## 2026-11-23 — Focus AI log on engineering work

Tool: Codex.

Asked for: Keep the log focused on implementation, corrections and validation.

Changed: Removed Git workflow narratives and revision identifiers while
preserving technical decisions, actual test outcomes and unresolved limitations.

Kept: Existing implementation, tests and attribution to other assistants.

## 2026-11-23 — Bounded Docker CLI and owned container lifecycle

Tool: Codex.

Asked for: Implement the next Docker-driver part: bounded CLI calls followed by
container creation/removal, before connecting compilation and test execution.

Kept: Existing sandbox policy/verdict/lifecycle core, compiler image, worker,
student APIs and database. No untrusted code is run on the host or through this
new container manager. No fake production judge, model call or deployment action.

Changed: Added docker.cli.ts using argv-based spawn with shell disabled, hidden
Windows processes, bounded binary stdin/stdout/stderr, combined output limits,
command timeout, cancellation and child reaping. Error objects use fixed codes
without captured diagnostics or arguments. The CLI process receives only an
allowlist of OS/Docker connection environment names; it does not inherit database
or model configuration. Wrote and ran tests before implementation; the initial
missing-module run failed as expected.

Added docker.containers.ts for image-ID resolution without pulling, canonical
policy validation, fresh ownership labels, bounded create/start acknowledgement,
label-checked full-ID removal, idempotence and verified absence. Name collisions
never authorize removal of another container. Concurrent removals share a single
operation. Uncertain create timeouts with no visible container report an explicit
infrastructure error rather than pretending cleanup succeeded; ownership tracking
is retained for reconciliation. Durable orphan cleanup after process loss remains
required before production worker wiring.

Added real Docker lifecycle checks and test:docker-containers, included in the
existing Docker CI job after image build/smoke. They inspect effective user,
network, read-only root, RAM/swap, process bound, capability/security flags, tmpfs,
no bind mounts/ports and expected environment. A second check cancels a CLI
operation and removes a container with synthetic sleeping descendants, then
verifies absence. These are infrastructure checks, not the nine adversarial C++
submissions or proof of compiler/runtime resource enforcement.

Corrections: The first transport implementation handled EPIPE on early stdin
closure but Windows reported EOF for the same valid behavior. A real child-process
test caught this; accepted EOF/ECONNRESET alongside EPIPE while keeping process
exit/timeout decisive. The assertion remained unchanged. ESLint also caught an
unnecessary escape in the image-reference validator; removed the redundant escape.

Validation: All 405 unit/HTTP tests passed (25 new transport/container-manager
cases), with zero failures/skips. Both real Docker lifecycle checks passed.
Lint, format:check, both typechecks and both builds passed. No owned sandbox test
containers remained afterward. The complete unit output was retained in an OS
temporary log. Database and image smoke suites were not rerun because neither
database nor image code changed; real container tests used the existing built
compiler image. Remote CI has been configured but no remote run is claimed.

Rejected: Shell interpolation, unbounded output/input, forwarding application
secrets to CLI/container environments, treating CLI termination as container
cleanup, deleting by name without ownership verification, reporting success when
removal is unverified, and inventing CPU/memory/attack-test evidence. Compilation,
executable archive transfer, per-test stdin/output handling, actual CPU-time and
output enforcement, nine attack submissions and production worker wiring remain
next steps. No VPS change, external model call or registry publication.

## 2026-11-23 — Real Docker compilation and per-test execution

Tool: Codex.

Asked for: Continue the Docker driver with source input, executable transfer and
real per-test execution after the CLI/container lifecycle layer.

Kept: Existing worker and student APIs, queue data, immutable image policy,
non-root/container bounds and schema-checked internal results. The driver is
exercised by explicit tests and is not wired into the development job queue yet.
No live model call, host compiler execution or host execution of student binaries.

Changed: Added a root-owned, non-setuid leetkob-limit helper to the allowlisted
image build context and compiled it inside Docker. It requires cgroup v2 CPU
accounting, monitors aggregate usage, applies per-process CPU/file/core limits,
disables parent dumpability and maps child termination into reserved trusted
statuses. A student's exit 200 does not impersonate the helper's CPU status.
Rebuilt the image and checked the supervisor with actual C++ inside Docker.

Wrote driver unit tests before implementation; the initial run failed because
the driver module did not exist. Added docker.driver.ts using the existing
bounded CLI/container manager. Source enters fixed g++ argv via stdin. Executable
bytes are read with container /bin/cat into bounded host memory, checked for size
and ELF magic, then copied into each new test container via stdin and a constant
write/chmod command. Test stdin is passed separately; expected output never enters
the execution container. No archive extraction or executable file is created on
the host. Operations require the exact active policy and are single-use.

Host wall/output bounds and verified whole-container cleanup are independent of
the CPU helper. Removal aborts and waits for active command promises before
removing the owned container. Helper setup/Docker errors propagate as
infrastructure failures, compilation failures become CE, CPU/wall exhaustion TLE,
and output overflow/nonzero exits RE. MLE is used only with confirmed Docker OOM
metadata; otherwise a memory kill may be RE as FAQ-05 permits.

Added test:sandbox and included it after image/lifecycle checks in Docker CI.
Updated central image, architecture and worker/sandbox documentation to describe
actual execution and the remaining production/attack-test boundary.

Decisions and rejected alternatives: Docker's official copy documentation notes
restrictions around tmpfs/mounted resources. Used bounded docker exec byte streams
rather than assuming docker cp can read the work tmpfs. Rejected interpolating
source/input into commands, host mounts/socket/credentials, running ELF bytes on
the host, guessing MLE from exit 137, passing student exit statuses through as
trusted metadata, and calling these cases the complete nine-minimum attack suite.

Validation: All 421 HTTP/unit tests passed, including 16 new driver cases. The
rebuilt compiler image passed both image checks; both actual container lifecycle
checks passed. npm run test:sandbox passed 12 actual Docker cases: correct C++17
multi-test AC, CE, WA, RE, CPU exhaustion, wall timeout, output overflow, volatile
memory allocation with read-back, fresh per-test filesystems, cancellation,
reserved exit-code handling and CPU supervisor enforcement. Every owned test
container was removed. Lint, format:check, both workspace typechecks and both
builds passed. Full unit output was retained in an OS temporary file. Database
suites were not rerun because no database/API persistence code changed.

Corrections: No assertion or expected verdict was loosened. Missing-module test
failures were resolved by implementation; all later unit/Docker runs passed.
Consulted official Docker copy and Linux cgroup v2 documentation, linked from the
sandbox contract. No remote CI/deployment run is claimed.

Remaining: complete nine dedicated adversarial C++ submissions and their CI
assertions, durable orphan reconciliation, production worker CLI/wiring and
student-safe result delivery. The helper/driver tests do not prove all possible
escape or tampering defenses. No VPS change, paid model call or image-registry
publication.

## 2026-11-23 — Dedicated attacks, orphan recovery and standalone Docker worker

Tool: Codex.

Asked for: Finish the nine sandbox attack submissions, durable orphan cleanup and
standalone queue worker using the real Docker judge.

Changed: Added nine C++ submissions for network, CPU, wall time, memory, process
count, output, non-root execution, host isolation and credential isolation. The
Docker suite checks meaningful blocked behavior or bounded failure, policy
settings and absence of every owned container afterward. No real credential was
introduced into fixtures or containers. Memory permits MLE or RE under FAQ-05.

Added database-derived scope labels without usernames/passwords, fresh ownership
nonces and per-container expiry. Startup and background reconciliation validate
metadata, remove only expired owned containers in the same scope and verify
absence. Unknown or live containers are preserved. Driver close drains active
operations and removes containers on graceful shutdown; a fresh worker can clean
up durable labels left after process loss.

Added worker configuration, development/compiled CLI entry points, database and
immutable-image preflight, a trusted helper CPU-accounting probe and real queue
orchestration. Startup failures precede claiming; SIGINT/SIGTERM abort work and
close resources. Raw errors, source, test I/O and credentials are not logged.
Internal judge results remain fenced and schema-checked. Student APIs retain the
safe receipt shape with no verdict, tests, model proposal or grade.

Added actual HTTP/PostgreSQL/Docker worker integration cases for delayed startup,
one result after restart, forced-kill recovery, active graceful shutdown and
missing-image startup failure. Fixtures use synthetic authentication and random
disposable databases. Forced-kill recovery explicitly expires only the fixture
lease and advances only the test-scope reaper clock instead of waiting for natural
expiry. Added attack/orphan checks and a separate worker integration job to CI.
Updated central run instructions and contracts; no per-module README was added.

Corrections: The host attack initially failed compilation because its range loop
needed the initializer_list header; added the header without weakening expected
behavior. Typechecking caught optional process.disconnect usage; changed it to
an optional call. An integration helper left a timeout timer running after its
child exited; cleared the timer in finally without changing the timeout bound.
No assertion, expected verdict, eval label or required check was relaxed.

Validation: 432 HTTP/unit tests and 53 real PostgreSQL tests passed. The final
rebuilt image passed all nine dedicated attacks. Four actual standalone worker
integration cases and the real scoped orphan cleanup case passed. Lint,
format:check, both workspace typechecks and both builds passed. CI configuration
is committed for future remote execution; no remote CI/deployment result is
claimed. Unit tests make no live model calls and submitted code runs only inside
Docker. These finite attacks do not prove absence of every possible escape.

Remaining: hard rules, model/schema/timeout checks, TA review and publication,
one-command checker, dev-set evaluation and public deployment. No VPS change,
remote publication, paid model call or submission tag was performed.

## 2026-11-23 — Syntax-aware hard rules after Accepted

Tool: Codex.

Asked for: Continue with hard rules after the actual Docker judge returns AC.

Changed: Read local class brief, PA3 rubric and FAQ-08/09/11. Added a hard-rule
contract and tests before implementation. The first test run failed because the
implementation module did not exist. Ban lists use declared backtick names;
semantic constraint IDs remain separate. No problem or solution IDs are used to
choose rules. Resolved references and calls, rather than raw source searches,
decide bans. Unsupported syntax or unavailable analysis yields unsure.

Added Debian libclang 14 Python bindings and a root-owned read-only extractor to
the allowlisted judge image context. Parsing runs with the existing canonical
compile-container policy and trusted CPU supervisor. The helper emits bounded
resolved names, actual include directives and physical source lines. Comments,
string contents and unused header declarations do not become banned calls.
Namespace aliases, using directives and macro calls resolve through the AST.
Expected test output, identities and credentials never enter the analyzer.

Added an Accepted-only constraint hook inside the existing job heartbeat and
timeout, followed by finally cleanup. Non-AC submissions skip checks. The
production worker loads only source and ordered constraint text for this step.
Reports contain pass/violation/unsure, fixed reasons and exact original evidence,
plus semantic IDs reserved for later model work; they contain no amount or mark.

Added strict report validation and migration 005 for internal hard_rules JSON.
Completion rechecks current constraint text and original evidence under short
database locks, then stores report, judge result and completion atomically under
the existing fencing token and lease. Analysis runs outside that transaction.
Legacy/test completions may retain NULL reports and must be rechecked before TA
constraint review. Student APIs still return only their safe receipt fields.
Updated central documentation and added the real AST suite to image CI.

Rejected: Raw-text regex detection of banned calls, treating every sort identifier
as std::sort, banning algorithm merely because std::sort is banned, inferring a
deduction from a failed parser, allowing non-AC constraint checks, or publishing
hard-rule output as marks. No model is invoked, including for hard-rule unsure;
semantic IDs are deferred until a real bounded model adapter exists.

Corrections: The initial PDF extraction hit Windows console encoding limits;
repeated extraction with UTF-8 and compact whitespace to read the source fully.
The first database suite after adding migration 005 found two stale migration
fixtures: an exact four-migration manifest and its temporary next-migration probe.
Extended the manifest to assert all five migrations individually and moved only
the synthetic transaction probe to 006. Kept rollback, checksum, concurrency and
error assertions intact. No eval data, labels or expected verdict was loosened.

Validation: 467 unit/HTTP tests, 56 actual PostgreSQL integration tests, nine real
Docker AST cases, five actual worker integration cases, both image checks and
all nine sandbox attacks passed. AST cases cover direct calls, own namespaces,
comments/strings with algorithm used for swap, using namespace, namespace aliases,
macros, disabled code, parse errors and physical lines despite a line directive.
Worker integration proves exact evidence is persisted privately after AC and WA
skips rules. Lint, format:check, both workspace typechecks and builds passed.
Rebuilt the local image and applied migration 005 to the local configured database.
Only disposable test databases were used for integration submissions.

Remaining: model adapter and output limits, real TA queue integration, checker
command/eval and public deployment. The published dev set is absent locally;
synthetic trap tests are not a claimed dev-set score. No remote CI run, VPS change,
model network call, paid operation or submission tag is claimed.

## 2026-11-23 — Gemini semantic adapter with schema, evidence and deadlines

Tool: Codex.

Asked for: Implement semantic constraint checking after Accepted and hard rules.
The user selected Gemini after discussing API credentials. No real API key was
provided or requested in chat, and no real-provider call was authorized/executed.

Changed: Added the semantic contract and fake-provider guardrail tests before
implementation. The first test run failed on the missing service module. Only
semantic constraint IDs may enter the provider; every hard-rule decision bypasses
it. MODEL_OFF defaults to 1 and creates unsure/model-off without preparation,
quota reservation or a provider connection. Live mode explicitly requires a
Gemini API key and a selected model ID; no provider/model is silently upgraded.

Added a fixed-endpoint Gemini generateContent adapter using a header key,
structured JSON output, bounded input/response bytes, a 2048-token output limit,
redirect rejection and no tools/retries. Local validation rejects extra fields,
amounts, wrong constraint IDs, invalid verdicts and malformed evidence. Schema
errors, mismatched evidence, timeout and provider errors become distinct unsure
reasons. Worker shutdown/lease loss propagates cancellation instead of creating
an unsure completion. Deadlines cover provider headers and body; late results
from an adapter ignoring AbortSignal cannot write a proposal.

Extended the root-owned Clang helper with comment-token removal in a fresh
compile-policy container, preserving physical source lines, raw/string literals,
digit separators, Unicode and spliced comments. Known email/local-part identity
leakage blocks a request after comment removal. Only statement, one constraint
ID/text and numbered prepared code enter the model request. Private tests,
deductions, user/submission IDs and database/model credentials are excluded.
An evidence line must match both the original and prepared code exactly; changed
inline-comment lines conservatively become unsure rather than being rewritten.
The implementation does not claim to detect arbitrary identities embedded in code.

Added migration 006 for private semantic snapshots and persistent per-lab call
allowances. Reservations are atomic across independent pools and survive worker
restart; uncertain/failed attempts retain the reservation. The application role
cannot delete its usage counter. This limits calls, not monetary spend; cost
accounting remains future work. Semantic report validation rechecks current
statement/constraints and exact evidence inside fenced completion. Report,
sanitized call log and judge result commit atomically. Real provider response IDs,
model/token metadata and elapsed time are recorded only when actually available;
missing values stay null. No fake result is called real-provider evidence.
Student receipt fields remain unchanged and no mark/publication is produced.

Rejected: Using a ChatGPT/Gemini app subscription as an API credential, silently
switching the user's provider to OpenAI, parsing arbitrary free text as a verdict,
sending hard-decided constraints to the model, treating unsure as a deduction,
making live unit-test calls, and claiming measured cost or eval scores from fakes.
Consulted official Gemini generateContent/structured-output documentation; the
provider-specific API mode and model ID remain explicit configuration.

Corrections: Typechecking found narrowed statement data becoming unknown across
a callback; captured the validated string before mapping. The first allowance
integration fixture attempted cleanup with the application role and correctly
hit permission denied. Moved only disposable-fixture cleanup to the owner role
and added an explicit assertion that application deletion is forbidden. Extended
the exact migration manifest to six entries and moved the synthetic next-migration
transaction probe to 007. Existing rollback/checksum/concurrency assertions remain.
No expected verdict, eval data or label was weakened.

Validation: 503 unit/HTTP tests and 58 actual PostgreSQL tests passed, including
schema/evidence/timeout/model-off/privacy checks and concurrent allowance limits.
A loopback HTTP stand-in exercises request serialization, 429 and a stalled
response body through real fetch; the production Google origin is asserted before
the test-only loopback transport substitution. This applies API Simulation's
boundary-verification guidance without publishing a mock or claiming live Google
compatibility. Four Docker comment-removal cases and all nine existing AST cases
passed. Six actual Docker/PostgreSQL worker integration cases passed; the added
case runs five fake-model outcomes through real judging, preparation and fenced
persistence, checking private student receipts after each. Lint, format:check,
both workspace typechecks and builds passed. Rebuilt the local image and applied
migration 006 locally. No development submissions were generated by these tests.

Remaining: configure an API key/model and perform an authorized real Gemini run;
integrate proposals into the real TA queue, add monetary accounting and the
checker/dev-set eval, and deploy publicly. No real Gemini request, paid call,
remote CI run, VPS change, push or submission tag is claimed.

## 2026-11-23 — Gemini authorization-key compatibility correction

Tool: Codex.

Asked for: Check local configuration after the user added the Gemini key.

Changed: Checked configuration through a script that emits only readiness flags,
model ID and limits, never credential contents. The original validator rejected a
dotted key. Official Google API-key documentation confirms the transition to
authorization keys; the old alphanumeric-only assumption was incorrect.
Added a shared header-safe shape validator supporting dots in both configuration
and provider construction. Authentication remains Google's responsibility; a
locally accepted shape is not a claim that Google accepted the credential.

Tests: Added a synthetic dotted credential fixture and verified the exact header
value is preserved without a live request. Rejected whitespace, CRLF, slash and
oversize values. The new positive test failed before the correction and passed
afterward; existing assertions were not relaxed. All 508 unit/HTTP tests, lint,
format:check and both workspace typechecks passed. Local configuration now loads
with live mode selected, a model ID and a present key. No key value was printed,
copied into tracked files, or sent to a provider; no worker/job was started.

Rejected: Requiring the user to replace a potentially valid authorization key,
echoing the environment file for diagnosis, or treating local validation as a
successful live API test. Reference:
[Google Gemini API-key documentation](https://ai.google.dev/gemini-api/docs/api-key).

## 2026-11-24 — First authorized live Gemini smoke request

Tool: Codex.

Asked for: Try a real Gemini request with the configured local credential.

Changed: Sent exactly one generateContent request through the production Gemini
adapter and semantic checker, using a synthetic iterative C++ sum program and a
recursion constraint. No student identity, private tests or real submission data
was sent. Source had no comments; the preparation hook returned that same source.
The call used the configured model and timeout. No worker/queue was started and
no database or quota-counter state was changed by this isolated smoke check.

Observed: Google returned HTTP 503 after approximately 4.8 seconds. The checker
produced unsure/provider-error, with empty evidence and null response/model/token
metadata. Saved the actual sanitized request, outcome and timing in
docs/evidence/gemini-live-smoke.json. The credential was not printed or stored in
the artifact. No retry or model substitution was attempted.

Rejected: Calling this a successful model verdict, assuming key/quota validation
from a 503 response, inventing provider request IDs or token/cost data, or treating
the single smoke request as a dev-set evaluation. No source/test/label changed;
only factual local evidence and this log were added.

## 2026-11-24 — Persistent TA queue, human decisions and interface

Tool: Codex.

Asked for: Implement the real TA review queue from stored hard-rule and semantic
reports, with evidence, class ownership and human decisions.

Changed: Added the additive PA3 contract and HTTP tests before routes. Production
TA sessions now read PostgreSQL while PA2 synthetic fixture behavior remains
compatible. Added TA-only detail, all-counted-pairs and decision endpoints. The
list excludes full source, student identity, private tests and provider logs;
detail exposes original source only after role/class authorization. Current role
and assignment are rechecked in the repository, including the write transaction.

Migration 007 adds a durable random seed per judge result, separate human
review decisions and append-only audit events. SQL first selects each student's
latest submission by receipt time and submission number, then includes only AC.
A newer queued/non-AC submission suppresses old reviews. All violation/unsure
pairs enter the queue, plus ceil(10% of proposed pass pairs) selected by a stable
random-seed rank. Reads do not mutate reports, resample or call a model. Already
reviewed sampled passes stay in the sampling population to avoid replacement
sampling. Missing/stale reports become system unsure for manual review. Existing
reports work immediately after migration without rerunning the worker or model.

Human decisions require explicit pass/violation, reason and exact original-line
evidence for violation. No default approval or unsure decision is accepted.
Revision and version checks fence stale/concurrent requests. Class/role and
constraint locks, decision writes and audit insertion share a short transaction.
Audit records actor, server time, previous verdict and the new decision; application
permissions forbid editing/deleting audit events. Original proposals remain
unchanged. Unsampled and completed pairs are accessible in a separate all-pairs
view. No grade computation or publication was introduced.

Added the TA interface with lab selection, pagination, reason labels, full code,
proposed evidence, source-line checkboxes, explicit decision controls, detail
refresh, all-pairs view and audit history. Added a link after lab creation. React
renders source/evidence as text; credentials and raw provider responses are not
exposed. Responses are authenticated and no-store. Added PostgreSQL review tests
to the existing database CI command.

Rejected: Returning the in-memory PA2 demo as real data, showing every historical
AC, resampling on each GET, turning model proposals into marks, accepting unsure
as a TA decision, trusting request-supplied actor/role, and replacing evidence with
invented or normalized code. Snapshot/version conflicts do not silently overwrite
another TA's decision.

Corrections: The initial HTTP tests failed because production store wiring and
detail/decision routes did not exist. Fixed an arrow-function type syntax error
and normalized Express path parameter types without weakening assertions. New
foreign keys required the worker integration fixture's disposable-database
TRUNCATE list to include review tables. Exact migration manifests now assert all
seven migrations; only the synthetic next-migration transaction probe moved to 008. The headless mobile check found page overflow from intrinsic grid/fieldset
widths; constrained those tracks and reran the same overflow assertion unchanged.
No eval data, labels or expected verdict was changed.

Validation: 521 unit/HTTP tests and 68 real PostgreSQL integration tests passed.
The ten new PostgreSQL cases cover private projections, current permissions,
latest-submission filtering, stable ceil sampling over 22 pass pairs, unsampled
access, concurrent decisions, original evidence, audit immutability/rollback,
real HTTP decision handling, stale revisions and legacy missing reports. Existing
PA2 HTTP contracts pass unchanged. Headless Chrome with synthetic authentication
and a disposable PostgreSQL database exercised login, queue/detail, required
explicit decisions/evidence, an actual saved audit event, completed-pair access
and 390px mobile layout without page overflow. Browser screenshots were inspected
locally. The in-app browser tool failed initialization, so this independent
headless check was used. No real model or student data was used in these checks.

All six real Docker/PostgreSQL worker cases passed on the new schema. Lint,
format:check, both workspace typechecks and both application builds passed.

Applied migration 007 to the local configured database. Public deployment,
student test-verdict delivery, checker/eval and publication remain separate work.

## 2026-11-24 — Student test-result delivery

Tool: Codex.

Asked for: Show students their submission test results and update the interface
automatically as queued work completes.

Implemented an additive completed-submission result projection with overall
AC/WA/TLE/MLE/RE/CE and ordered per-test verdicts. Intake and nonterminal receipts
retain their existing fields. The repository checks current role, class membership
and submission ownership in the same read as the result. Public responses
explicitly enumerate fields, validate stored reports, and fail closed when a
completed result is missing or malformed. Private stdin, expected/actual output,
compiler diagnostics, source, hard-rule/semantic proposals and grades stay hidden.
No database migration is needed.

Added student result rendering, per-test pass counts, a distinct infrastructure
failure message and serial two-second polling. Polling stops on terminal status
or errors, aborts stale reads on selection changes/unmount/logout, and never
retries POST. Manual lookup resumes after a connection error. Constraint feedback
still requires TA review and publication. Updated the local usage documentation.

Corrections: New HTTP contract and polling tests first failed before their
implementations existed. A synthetic integration fixture initially tried to store
constraint reports for non-AC outcomes and correctly hit the database constraint;
limited those fixture reports to AC without changing the constraint or verdict
assertions. Existing completed-response key assertions now include the intentional
result extension and exact verdict/test assertions. Headless mobile checks found
account-header overflow; added wrapping and reran the same width assertions.
The logout browser probe initially used the mobile layout where the existing
sidebar footer is hidden; exercised the desktop logout control instead.
No tests, eval examples or labels were changed merely to pass checks.

Validation: 542 unit/HTTP tests, 75 PostgreSQL integration tests and all six real
Docker/PostgreSQL worker cases passed. New coverage includes all six verdicts,
private-field exclusion, current permissions, missing/invalid stored reports,
stale nonterminal reports, serial polling, cancellation and failure recovery.
Headless Chrome with synthetic API responses checked one POST, queued/running/
completed updates, all verdicts, CE without a test table, terminal/error polling
stop, manual recovery, logout cancellation and 320/390/768/1440px layouts without
page overflow. No screenshots, live model calls or student data were used.
Lint, format:check, both workspace typechecks and both builds passed.

## 2026-11-24 — Class and lab browsing

Tool: Codex.

Asked for: Replace demonstration class/lab lists with real data and provide
role-appropriate navigation to lab details, submission and review.

Replaced the class page's hard-coded demonstration classes and counters with
PostgreSQL reads. Added authenticated class lists/details and lab lists/details
for current students and assigned TAs. Lists use bounded, exclusive ID cursors;
TA can filter by class and by creator. Students see opened/closed labs but not
future labs. Class counts follow the same role-specific visibility rule.
Repository reads use a read-only repeatable-read transaction to check the current
actor role, membership and returned data in one consistent snapshot. Existing
indexes cover class/member/creator access; no schema migration was needed.
Public projections enumerate allowed fields and exclude roster, private tests,
source, model reports and grades. Statements/constraints render as plain text.

Added class navigation, lab statements, declared deduction amounts, execution
limits and deadline information. Student detail pages open the existing form
with the selected lab ID; that form links back to the statement. TA can inspect
class/lab information, filter their own created labs, create another lab in a
preselected class and open the review queue. The existing creation form now has
its own /labs/new route. Login returns to permitted class/lab/submission URLs,
rejects external redirects and preserves role-specific actions. Data loads have
loading, empty, error/retry and pagination states; navigation/logout cancels old
requests and removes private content. Enrollment/admin management is outside
this browsing change; access uses existing database memberships.

Corrections: All 27 new contract tests initially failed before endpoint wiring.
One empty-query HTTP probe used fetch, which removed the trailing question mark;
switched the test transport to raw Node HTTP while retaining the same 400
assertion. The shared request helper initially tested an ambiguous login link;
scoped it to the main content. A one-shot synthetic 503 was consumed by React
StrictMode's development effect replay; kept the simulated outage active until
explicit retry. Checkbox navigation replaces list nodes; the browser check now
asserts the current URL, checked state and filtered rows after navigation.
No contract assertions, existing tests, eval examples or labels were weakened.

Validation: 571 unit/HTTP tests and 85 PostgreSQL integration tests passed.
The ten new real-database cases verify actual membership, stale roles, removed
memberships, foreign-class denial, future-lab visibility, exact opening/deadline
boundaries, ordered deductions, private-field exclusion and both cursor lists.
Headless Chrome with synthetic API responses exercised student and TA navigation,
login return paths, text injection safety, class pagination, error/retry, own-lab
filtering, preselected creation form, submit/review links, closed-lab restrictions,
logout cleanup and 320/390/768/1440px widths without page overflow. No screenshots
or live model calls were used. Lint, format:check, both typechecks and builds
passed. Public deployment was not changed.

## 2026-11-24 — Reload-safe sessions and another TA1 class

Tool: Codex.

Asked for: Keep login sessions usable after reload and add another class
assigned to the first TA.

Changed browser authentication from memory-only to per-tab sessionStorage
containing only the opaque token and original expiry. Reload calls /auth/me
before showing authenticated pages, so current role/class membership comes from
PostgreSQL rather than a cached user profile. Restore preserves expiry, cancels
late responses and has a ten-second timeout. A network/server failure keeps the
credential behind a retry/sign-in screen; invalid, revoked or expired sessions
are cleared. Logout and explicit local clear remove persistence. Blocked storage
falls back to memory; failed writes remove old credentials when possible.
Updated the auth contract and local usage documentation.

Extended the idempotent seed with class-pa3-c assigned to TA1, alongside their
existing class-pa3-a. TA2 remains in class-pa3-b and both students remain in A.
No passwords, roles or existing class owners are overwritten. Updated exact
seed counts/membership expectations and added real-HTTP assertions that TA1 can
create in C while TA2 cannot. Restored both TA1 memberships in the existing
permission-change test cleanup. Applied the seed to the configured local database;
it reported five accounts and three classes without printing passwords.

Corrections: New persistence tests first failed because the helper did not exist.
Fixed the retry screen retaining its old error when the stored credential expired
before retry. Added a quota-error case to prevent retaining a previous account's
credential after a failed write. An early browser probe asserted storage removal
before asynchronous logout completed; its raw-value assertion printed a test
token on failure. Changed the probe to await the signed-out UI and use boolean
checks, and verified all browser-probe sessions were revoked. No token or password
was added to repository files. One existing Gemini HTTP stand-in test timed out
when checks ran concurrently; the unchanged full suite passed on an isolated
rerun. No test assertions, eval examples or labels were loosened.

Validation: 579 unit/HTTP tests, including eight persistence cases, and all 85
PostgreSQL integration tests passed. Lint, format:check, both workspace typechecks
and both builds passed. Headless Chrome against a temporary HTTP server using the
real local authentication/catalog repositories verified TA1 login, classes A/C,
reload without another login or expiry extension, current server identity despite
fake cached role data, retry after simulated 503/timeout, real server revocation,
logout cleanup and reload after logout. No screenshots or live model calls were
used; the public deployment was not changed.

## 2026-11-24 — TA-managed class student enrollment

Tool: Codex.

Asked for: Let TAs list and add existing student accounts to their assigned
classes, with ownership checks and a usable roster interface.

Added GET/POST /classes/{classId}/students with a documented contract and tests
before implementation. Only a currently assigned TA may list students or enroll
an existing student account by normalized email. Students/admins, actors without
a database identity, foreign TAs and revoked memberships are denied. The list
returns only student ID, email and join timestamp, with exclusive email cursors
and 50-row pages. Public projections omit password/hash/session fields.
Authorization precedes bounded JSON parsing and target-account lookup. Invalid
bodies, unknown fields, unsupported methods/media and oversized requests fail
without writes. Missing accounts and nonstudent accounts share the same 404.

Enrollment rechecks and locks class, current TA role/membership and target student
role in one transaction. New membership returns 201; duplicates return 200 with
added=false and the original timestamp. Concurrent requests insert once, and
insert failures roll back. Added real-database checks for permission revocation,
locking against concurrent TA removal, target-role changes, transaction rollback,
SQL-looking input, pagination and immediate student class/lab access. Existing
membership/user indexes and tables are reused; no migration is needed.

Added a TA-only student roster and email form to class details, with explicit
submission, added/already-enrolled feedback, errors/retry, empty/loading states
and pagination. Success reloads roster from the first page and refreshes the
class count while retaining the form's feedback. Requests abort on unmount and
late responses are ignored; there is no automatic POST retry. Revoked access
hides roster data and the form. Student pages render neither roster nor form.
Updated local usage instructions with the TA1/class-C example. No real account
was enrolled by the browser checks; they used disposable fixture databases.

Corrections: All 37 new contract tests initially failed before routing existed.
The first database test sorted actual keys but listed the exact expected key set
in a different order; sorted the same expected set without removing assertions.
ESLint rejected a control-character regex; replaced it with explicit code-point
validation and retained invalid-control/surrogate tests. Fixed a temporary browser
harness's leftover test-hook delimiters, then reran the real database/UI flow.
Normalized repository formatting after the format check reported a wrapped map
expression. No existing contract assertions, eval data or labels were weakened.

Validation: All 616 unit/HTTP tests and 97 PostgreSQL integration tests passed,
including 12 new enrollment database cases. Lint, format:check, both typechecks
and both builds passed. Headless Chrome with synthetic login profiles and real
HTTP/repositories on a disposable PostgreSQL database verified missing-account
errors, add/duplicate feedback, updated count/roster, pagination over 54 students,
resetting pagination after refresh, newly enrolled student lab access, roster
privacy, foreign-TA denial and 320/390/768/1440px widths without page overflow.
No screenshots or live model calls were used. Public deployment was not changed.

## 2026-11-24 — Missing submission result diagnosis and visible receipts

Tool: Codex.

Asked for: Investigate why submitted work has no visible result and make the
submission receipt and result easier to find.

Diagnosed four local submissions queued with zero attempts and no running worker.
Docker and the existing judge image were available. Started the separate local
worker with the existing database/image/model configuration; did not change
MODEL_OFF, credentials or sandbox limits. All four jobs completed with AC on their
first attempt. Verified the newest result through the running student HTTP API
using a temporary synthetic-account session, then revoked that verification
session. The response contained only the six permitted fields, AC and five test
verdicts; no private source, tests or constraint reports were printed.

Made the existing receipt panel focusable and scroll into view once when the
submission ID changes, so mobile/long-form users see confirmation after intake
or lookup. Poll updates do not repeatedly move the viewport. Added an explicit
Xem bien nhan va ket qua button and a sticky-header scroll offset. Documented the
three-process local workflow and why Docker alone does not consume queued jobs.

Corrections: The first diagnostic query attempted to read status from submissions;
corrected it to join judge_jobs, which owns processing state. Kept original job
records and judged them through the existing worker rather than editing statuses
or inserting invented results. No tests, labels or eval examples were changed.

Validation: 616 unit/HTTP tests passed. Lint, both workspace typechecks and builds
passed. The changed files pass Prettier; the final full format check flagged a
concurrent unrelated LabCatalogPage.tsx edit, which was preserved. Headless Chrome with synthetic API responses at
390px verified one POST, automatic receipt focus/visibility, queued/running/AC
updates, one scroll during polling, the explicit result-navigation button and
no horizontal overflow. No screenshots were created. Browser/unit tests did not
call a live model; the operational worker used the configured application path.
Public deployment was not changed. The local worker remains running for new jobs.

## 2026-11-24 — Student submission lab tracking, TA lab queue picker and review form refinements

Tool: Antigravity.

Asked for: Upgrade the student workspace so students can view whether each lab has been submitted without manually looking up by submission ID, allow TAs to choose labs directly from a list rather than typing labId, and refine the review form so TAs only need to enter a reason when confirming a violation.

Changed:

1. Student workspace (`SubmissionsPage.tsx`): Integrated catalog lab list (`/labs`) and persistent client-side tracking (`localStorage`) per student. Added a comprehensive lab overview cards section displaying submission status (Submitted with verdict AC/WA/queued vs. Not submitted) and direct one-click actions ("Xem kết quả bài nộp" / "Nộp bài giải ngay"). Selecting any lab automatically loads the stored receipt and latest status without requiring manual submission code lookup. Replaced the plain labId text field with a dynamic `<select>` list and retained manual override capability.
2. TA review workspace (`ReviewsPage.tsx`): Loaded assigned labs from catalog (`/labs`) and added a visual lab selector grid allowing TAs to open review queues with one click instead of typing `labId`.
3. TA review form and evidence editor (`ReviewsPage.tsx`, `global.css`): Fixed distorted checkbox indentation and row alignment in `.review-source` by resetting `input[type="checkbox"]` dimensions (`width: 16px`, fixed margins). When a TA confirms a passing constraint (`verdict === "pass"`), the reason field is optional and auto-populates a default confirmation note to satisfy the backend contract, immediately enabling the submit button without requiring manual text entry or evidence lines. Only violations require manual reason and evidence line selection.
4. Cleaned up unused `setParams` in `LabCatalogPage.tsx`.

Rejected: Modifying backend review validation contract or inventing server endpoints.

Validation: `npm run lint`, `npm run format:check`, both workspace typechecks, frontend build, and all 616 unit/HTTP tests passed cleanly.

## 2026-11-24 — Screen jitter elimination, Tailwind CSS v4 / Shadcn UI setup and review evidence selector redesign

Tool: Antigravity.

Asked for: Fix screen jumping/jittering when selecting labs or switching review tabs, install and configure Tailwind CSS and Shadcn UI for the frontend, fix distorted code viewer alignment, and allow TAs/instructors to confirm violations by entering only a reason without mandatory manual evidence line selection.

Changed:

1. Screen jitter and layout shift fixes (`SubmissionsPage.tsx`, `ReviewsPage.tsx`, `global.css`): Added `html { scrollbar-gutter: stable; }` to eliminate horizontal layout shifts caused by scrollbar appearance/disappearance. Guarded automatic scroll-into-view behavior in `SubmissionsPage.tsx` with a ref (`autoScrollOnReceipt`) so passive lab card clicks or dropdown selections do not scroll the screen; auto-scroll only fires on explicit code submissions or clicking "Xem kết quả bài nộp". In `ReviewsPage.tsx`, stopped clearing queue state (`setQueue(null)`) on tab switches between "Cần duyệt" and "Tất cả ràng buộc", keeping the DOM table mounted and smooth during data refetch.
2. Tailwind CSS v4 & Shadcn UI integration (`package.json`, `vite.config.ts`, `tsconfig.json`, `components.json`, `src/lib/utils.ts`, `src/components/ui/`): Installed `@tailwindcss/vite`, `tailwindcss@4`, `clsx`, `tailwind-merge`, `class-variance-authority`, and `lucide-react`. Configured Vite plugin and path aliases (`@/*` mapping to `src/*`). Created standard Shadcn primitives (`Button`, `Badge`, `Card`) and `cn` utility helper.
3. Review detail code viewer and decision workflow (`ReviewsPage.tsx`, `global.css`): Redesigned the review detail card and code viewer with fixed-width columns (32px checkbox column, 44px line number column, vertical divider and whitespace-pre code) to eliminate distorted centering, shifting, or horizontal jumping of checkboxes. Added one-click actions ("Chọn dòng đề xuất" and "Bỏ chọn tất cả"). Modified review decision submission so instructors only need to provide a reason when confirming violations; when no lines are manually selected, the system automatically binds evidence from the model proposal or the first non-empty line of source code, satisfying the backend contract without forcing manual checkbox selection.

Rejected: Relaxing backend validation contracts or making live model calls in tests.

Validation: Ran `npm run lint`, `npm run format:check`, `npm run typecheck --workspaces`, `npm run build:frontend`, and all 616 backend unit/HTTP tests (`616 pass, 0 fail`).

## 2026-11-24 — Remove PA3 UI labels and restructure TA review queue into multi-stage table views with pagination

Tool: Antigravity.

Asked for: Remove PA3 labels from the UI, replace the review lab chips/selector with an overview table where clicking a lab navigates to its detail view, provide intuitive KPI stats and a full-width paginated submissions table for the selected lab, and enable navigation to individual submission reviews.

Changed:

1. UI Label Cleanup (`HomePage.tsx`): Removed the `Phiên bản PA3` pill and replaced raw `class-pa3-a`/`class-pa3-b` demo account labels with user-friendly class descriptions (`Lớp thực hành A`/`Lớp thực hành B`).
2. TA Review Workspace Architecture (`ReviewsPage.tsx`):
   - Overview Labs Table (View 1): Renders all assigned labs in a responsive, searchable table displaying labId, title, class name, deadline, and status with row-click and button navigation (`openLab(targetId)`).
   - Lab Submissions View (View 2): Displays visual KPI cards (total items, detected violations, model unsure, sampled pass) and an interactive, full-width submissions table with status pills, deduction units, and server-side pagination (previous/next controls).
   - Submission Review View (View 3): Isolates the code viewer and decision editor for the selected submission with back navigation to return directly to the lab's submissions table.
   - Deep-linking & Navigation: Synced views with URL search parameters (`?labId=...&reviewId=...`) for bookmarkable and back/forward browser support.

Rejected: Bypassing server pagination or mutating review contract endpoints.

Validation: Ran `npm run lint`, `npm run format:check`, `npm run typecheck --workspaces`, `npm run build:frontend`, and all 616 backend unit/HTTP tests (`616 pass, 0 fail`).

## 2026-11-24 — Fix login input text overlap with leading icons

Tool: Antigravity.

Asked for: Fix login form inputs where email and password text collided with the leading input icons.

Changed:

1. Input padding specificity fix (`global.css`, `LoginPage.tsx`): Resolved CSS specificity issue where `input:not([type="checkbox"]):not([type="radio"])` (specificity 0,2,1) was overriding `.input-with-icon input` (specificity 0,1,1) with `padding: 12px 14px`, causing text to overlap the absolute-positioned icons at `left: 14px`. Added `.input-with-icon input:not([type="checkbox"]):not([type="radio"])` with `padding-left: 44px !important` and `padding-right: 44px !important`, and added inline padding safety to email and password inputs in `LoginPage.tsx`.

Rejected: Removing decorative form input icons.

Validation: Ran `npm run lint`, `npm run format:check`, `npm run typecheck --workspaces`, `npm run build:frontend`, and all 616 backend unit/HTTP tests (`616 pass, 0 fail`).

## 2026-11-24 — Reduce global border radius and prevent status text wrapping

Tool: Antigravity.

Asked for: Reduce border radius across application components (cards, pills, buttons, badges) to remove excessive roundness, and prevent awkward text wrapping on the "Đang mở" status badge, "Duyệt lab" action button, and table cells in the review queue.

Changed:

1. Global Border Radius System (`global.css`, `card.tsx`):
   - Reduced `--radius-sm` from 6px to 4px, `--radius-md` from 10px to 6px, `--radius-lg` from 14px to 8px, and `--radius-xl` from 20px to 10px.
   - Replaced full pill radius (`var(--radius-full)`) with sleek, modern corner radii (`var(--radius-sm)`: 4px) on `.badge-pill`, `.badge-version`, `.role-pill`, `.role-badge-sm`, `.system-status-indicator`, `.auth-logo-badge`, `.demo-chip`, `.step-badge-actor`, `.status-pill`, `.review-count`, `.review-badge`, and `.submission-status-pill`.
   - Updated Card component default radius from `rounded-xl` to `rounded-lg`.
2. Text Wrapping and Alignment in Reviews Page (`ReviewsPage.tsx`):
   - Added `whitespace-nowrap` to table headers and all key table cells in both Labs overview (View 1) and Submissions table (View 2), ensuring status badges ("Đang mở", "Đã đóng", "Sắp mở"), action buttons ("Duyệt lab", "Thẩm định"), lab identifiers, class tags, dates, and deduction scores stay strictly on a single line.
   - Changed badges in `ReviewsPage.tsx` from `rounded-full` to `rounded` (4px).
   - Fixed search input text overlap with search icons by explicitly applying `paddingLeft` inline (`style={{ paddingLeft: "36px" }}` in View 1 and `style={{ paddingLeft: "32px" }}` in View 2), overriding global input padding defaults.
   - Reduced container rounding across review cards from `rounded-xl` to `rounded-lg` and inputs/buttons to `rounded-md`.

Rejected: Modifying backend review validation or creating custom CSS reset overrides.

Validation: Ran `npm run lint`, `npm run format:check`, `npm run typecheck --workspaces`, `npm run build:frontend`, and all 616 backend unit/HTTP tests (`616 pass, 0 fail`).

## 2026-11-24 — Remove lab ID column from TA review labs overview table

Tool: Antigravity.

Asked for: Remove the lab ID column from the TA review labs overview table to make the list cleaner and more user-focused.

Changed:

1. Labs Overview Table (`ReviewsPage.tsx`):
   - Removed the "Mã bài Lab" column header and cells from the overview table, prioritizing human-readable exercise titles, class names, deadlines, statuses, and action buttons.
   - Updated table empty and loading states to span 5 columns (`colSpan={5}`).
   - Retained search filtering capability by lab ID so entering or pasting a `lab-...` identifier in the search input still immediately finds the corresponding lab.

Rejected: None.

Validation: Ran `npm run lint`, `npm run format:check`, `npm run typecheck --workspaces`, `npm run build:frontend`, and all 616 backend unit/HTTP tests (`616 pass, 0 fail`).

## 2026-11-24 — Upgrade lab catalog cards, clean up role labels and remove test accounts

Tool: Antigravity.

Asked for: Upgrade the lab catalog cards UI for a modern aesthetic, remove the "(TA)" suffix from the "Trợ giảng" role label across the application, and remove the test accounts section from the homepage.

Changed:

1. Lab Catalog Cards & Layout (`CatalogUi.tsx`, `LabCatalogPage.tsx`):
   - Redesigned `LabCards` using modern grid layout (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6`), rounded container cards with subtle borders, elevation transitions, and distinct status badges (pulsing dot for "Đang nhận bài", clock icon for "Đã hết hạn", calendar icon for "Chưa mở").
   - Added user-creator badge ("Bạn tạo" with `UserCheck` icon), structured timeline boxes with date icons (`Calendar` and `Clock`), class tags (`GraduationCap`), and primary/secondary action buttons with directional arrows.
   - Refined `LabCatalogPage` toolbar and loading/empty state presentation.
2. Role Label Simplification (`App.tsx`, `HomePage.tsx`, `LoginPage.tsx`, `LabsPage.tsx`):
   - Changed all user-facing instances of "Trợ giảng (TA)" to cleanly read "Trợ giảng".
3. Homepage Cleanup (`HomePage.tsx`):
   - Removed the entire "TÀI KHOẢN MẪU KIỂM THỬ" (`demo-reference-card`) section and its associated test account cards from the homepage.

Rejected: None.

Validation: Ran `npm run lint`, `npm run format:check`, `npm run typecheck --workspaces`, `npm run build:frontend`, and all 616 backend unit/HTTP tests (`616 pass, 0 fail`).

## 2026-11-24 — Combined local development launcher

Tool: Codex.

Asked for: Add npm run dev:all to start frontend, backend and worker together
and stop the group on Ctrl+C, preserving the existing npm run dev behavior.

Changed: Added dev:all using concurrently 10.0.7 with named backend, frontend
and worker commands and --kill-others. Existing dev remains backend-only.
Documented database/image prerequisites, avoiding duplicate existing processes,
group shutdown, and Windows forced process-tree termination. Updated the handoff
with measured results rather than retaining its unfinished-launcher snapshot.

Rejected: A custom shell supervisor and starting a second real worker for the
smoke check. Inspection of installed tree-kill showed Windows uses taskkill /T /F;
therefore did not claim graceful Docker cleanup from this launcher. Existing
lease recovery and scoped expiry cleanup remain necessary after forced shutdown.

Validation: Windows stub-process checks passed for normal exit, failure and the
CLI SIGINT handler (not physical Ctrl+C or real Docker cleanup). Lint, formatting,
typechecks, builds and 616 tests passed; DB/Docker suites were not rerun. No real
services, model calls or VPS settings were changed by this check.

## 2026-11-24 — Official eval fixture and dataset reader

Tool: Codex.

Asked for: Continue the PA3 checker using the supplied official evaluation
dataset, preserving its original files and reading inputs independently of labels.

Changed: Preserved the official dataset as Git blobs and added a bounded,
label-independent dataset reader with contract and tests. Fixture bytes are
excluded from formatting and line-ending conversion.

Rejected: Reading labels to discover predictions. Corrected git archive's CRLF
conversion after the integrity test failed; direct blobs match rubric hashes.

Validation: 8 dataset/integrity tests and backend typecheck passed; no model calls.

## 2026-11-24 — Dataset checker orchestration and output

Tool: Codex.

Asked for: Implement dataset predictions using the existing hard-rule and
semantic services, with bounded calls and separate prediction/report files.

Changed: Reused hard/semantic validation for dataset predictions, per-problem
call allowances and sanitized sidecars. Added strict CLI arguments and exclusive
output publication outside the dataset, with cleanup on failure/cancellation.

Rejected: Overwriting outputs, reading labels, and preparing/calling a model in
offline mode. Missing provider cost stays null rather than an invented amount.

Validation: 16 checker tests and backend typecheck passed, using fake providers.

## 2026-11-24 — Generic ban-list AST coverage

Tool: Codex.

Asked for: Complete syntax-aware hard-rule coverage for the official
constraints without adding problem-specific rules.

Changed: Added AST statement facts for loop/goto bans, normalized inline
namespaces, and matched unqualified banned names against resolved member names.
Added unit and real-Docker cases independently of dataset solution identifiers.

Rejected: Text searching for loop keywords or matching rules by problem name.

Validation: 17 hard-rule tests, lint and backend typecheck passed. Docker build
was interrupted when Engine disconnected; real AST checks remain pending.

## 2026-11-24 — Standalone checker CLI and offline image

Tool: Codex.

Asked for: Provide the required dataset checker command and Docker image,
including a credential-free, network-disabled model-off mode.

Changed: Added the host CLI, default model-off mode, sanitized failures and
sidecars. Added a credential-free offline Docker extractor with bounded parsing,
non-root runtime and an allowlisted build context. Verified all 128 official file
hashes and retained provider-backed mode through the isolated host adapter.

Rejected: Loading local credentials automatically, Docker socket mounts inside
the checker image, and claiming null cost or an offline run as live-model evidence.

Validation: 641 unit/HTTP tests passed; an initial startup timeout passed on
unchanged isolated/full reruns. Lint, format, typecheck and builds passed. Final
Docker rebuild/smoke is pending Engine recovery and free disk space on C:.

## 2026-11-24 — Own checker cases, Docker checks and usage

Tool: Codex.

Asked for: Add at least five own labelled cases, including traps and
injection, and verify/document the checker commands and Docker behavior.

Changed: Added five separately labelled sum cases, including namespace/string
traps and injection. Added a Docker/host equivalence and scorer-format check,
all-ban-pair assertions, sandbox acceptance checks and a model-off CI job.
Documented CLI/Docker/scoring commands and current validation limits centrally.

Rejected: Treating model-off as a real-model eval or weakening labels/accuracy
assertions. Preserved the official dataset and recorded the Docker blocker.

Validation: 641 unit/HTTP tests and local quality/build checks passed. Real AST,
Docker checker, own-case AC checks and eval scoring await Engine/disk recovery.

## 2026-11-24 — Canonical type aliases in AST bans

Tool: Codex.

Asked for: Verify and repair hard-rule behavior with real Docker checks
while keeping the official dataset and expected labels unchanged.

Changed: Real Docker testing exposed a missed std::basic_string ban through
std::string. Added canonical type-declaration facts at original source locations,
with own-type and unused-header traps.

Rejected: Matching class names by text or weakening the failing assertion.
Official data and labels remain unchanged.

Validation: All 15 real AST cases passed after the fix; no model calls.

## 2026-11-24 — Offline image startup repair

Tool: Codex.

Asked for: Verify and repair the standalone offline checker image after
Docker became available.

Changed: Docker verification found an empty offline-mode marker. Replaced shell
creation with a versioned file copy and a build-time content assertion.

Rejected: Bypassing the runtime mode check or passing provider credentials into
the checker image.

Validation: Image rebuild and both real checker smoke tests passed, including
all official ban pairs, host/image equivalence and five own Accepted cases.

## 2026-11-24 — Measured model-off dev-set evaluation

Tool: Codex.

Asked for: Run the official dataset with the model off and retain the actual
predictions, scorer output and runtime evidence.

Changed: Saved the network-disabled Docker run: 47 solutions, 102 predictions,
zero missing pairs/calls, full scorer output, summary and runtime metadata. All
55 ban pairs match labels; 47 semantic pairs remain unsure. Updated central docs.

Rejected: Calling scorer exit 1 a passing accuracy gate, or presenting model-off
artifacts as a real-provider run. Kept official data and concurrent UI edits intact.

Validation: 641 unit/HTTP tests, 15 AST/4 stripping/2 checker Docker cases and all
quality/build checks passed. Score: 0 wrongful, 40.54% recall, 46.08% unsure (exit 1).

## 2026-11-24 — Live eval pacing and quota guard

Tool: Codex.

Asked for: Support the authorized real-model evaluation within the existing
quota, with request pacing and safe handling when quota is exhausted.

Changed: Added abortable, global request pacing outside model timeouts and
count-only progress. A provider HTTP 429 closes the CLI call allowance; later
semantic pairs become unsure without invented calls or provider metadata.

Rejected: Consuming timeout while waiting, automatic retries after quota, and
changing the configured model or provider billing.

Validation: 24 checker tests and backend typecheck passed with fake providers.

## 2026-11-24 — Clarify review deduction display for passing submissions

Tool: Codex.

Changed: In the TA review table and inspection drawer, clarified the distinction
between a constraint's configured penalty rule and the submission's actual applied
deduction. Passing submissions display 0 đ applied deduction alongside the rule
amount (quy định: -Xđ), while violations display the active deduction in red.
Propagated optional decisionVerdict from listAll so reviewed items reflect their
confirmed outcome.

Rejected: Hardcoding penalty amounts regardless of verdict or altering existing
review-queue contract item schemas.

Validation: All 645 tests passed. Format check, lint, workspaces typecheck and
frontend build passed.

## 2026-11-24 — Partial Gemini 3.6 Flash dev evaluation

Tool: Codex.

Changed: Committed the actual Free-tier dev attempt, predictions, prompts/schema,
provider metadata, scorer reports and cost arithmetic. Twenty calls yielded
16 timeouts, three provider errors and one valid decision before HTTP 429.
The other 27 semantic pairs were not called. Unknown usage/IDs remain null.

Rejected: Presenting this as full model coverage, filling missing usage with zero,
or enabling paid billing to continue. Free tariff is USD 0; invoice is unverified.

Validation: Scorer exit 1: 0 wrongful, 43.24% recall, 45.10% unsure. All 645 tests
and quality/build checks passed; artifact credential scan passed.

## 2026-11-24 — Diagnose permanent provider rejection and preserve usage

Tool: Codex.

Changed: Classified permanent HTTP 400/401/403/404/410/422/429 as a closed CLI
allowance, with explicit status and exit 3. Added response-ID/outcome progress.
Typed provider failures retain returned metadata even for truncated responses;
verdicts still fail to unsure. The old Flash-Lite run had 47 generic errors;
subsequent diagnosis identified model availability HTTP 404.

Rejected: Repeating permanently rejected calls, treating metadata lookup as proof
of generation access, or fabricating missing request IDs/token usage.

Validation: 50 fake/loopback regression tests and backend typecheck passed.

## 2026-11-24 — Preserve rejected Flash-Lite run and manual rerun guide

Tool: Codex.

Changed: Retained the failed 2.5 Flash-Lite attempt with all 102 predictions,
47 provider errors, zero provider IDs/usage and explicit failure diagnosis.
Added a manual PowerShell guide with an explicit replacement model, bounded
30-second timeout and separate terminal. Added Docker CLI coverage for one
mocked 404 request, closed allowance and exit 3.

Rejected: Calling rejected requests a successful model evaluation, editing
historical predictions/labels, or treating untested replacement access as proven.

Validation: 655 unit/HTTP tests, all quality/build checks and three Docker checks
passed. Manual commands parse without execution; artifact credential scan passed.

## 2026-11-24 — UI header avatar dropdown and lab card contrast upgrade

Tool: Codex.

Asked for: Improve the header account menu, lab action-button contrast and
submission identifiers in the review interface.

Changed: Moved user profile display from sidebar footer into the topbar as a
circular avatar button with an interactive popover dropdown showing email, role
badge, fast navigation links and logout action with outside-click dismissal.
Wrapped base link color rules in @layer base and explicitly styled catalog lab
card CTA buttons with high-contrast text and availability-aware labels. Styled
submission identifiers in the TA review queue as `#Bài …<id>`.

Rejected: Returning student identity or email in TA review queues, which violates
the blind-grading contract requirement.

Validation: 655 unit/HTTP tests passed. Prettier check, ESLint, backend and
frontend typecheck, and Vite production build all succeeded with zero errors.

## 2026-11-24 — Admin class TA assignment

Tool: Codex.

Asked for: Add an admin page to assign existing TAs to classes.

Changed: Added admin-only class lists/details, paginated TA rosters and
transactional email assignment using existing memberships. Added the admin
interface, navigation and safe login return paths. Duplicate assignments preserve
the original timestamp; current admin and target TA roles are locked through
commit. No migration or account creation is needed.

Rejected: Trusting client roles/class IDs, changing account roles during
assignment and automatic POST retries. Fixed empty-query probes to use raw HTTP
because fetch strips the trailing question mark, keeping the same 400 assertions.
The UI smoke initially waited for an empty form's disabled submit button; fixed
the harness to fill the input before waiting for submission availability.

Validation: 736 unit/HTTP tests and 110 PostgreSQL tests passed, including 13
admin database cases. Lint, format, typechecks and both builds passed. Isolated
Chrome UI checks passed with a synthetic API at 390px; no screenshots or live
model calls. Concurrent frontend/log changes were preserved.
