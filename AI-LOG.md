# AI-LOG.md — CSC13114 LeeTKOB

## 2026-11-28 — Manual production deployment

Tool: Codex.

Asked for: Deploy only when manually requested from GitHub Actions.

Changed: Added workflow_dispatch and restricted production deployment to manual
runs on main, retaining every existing CI dependency and deployment concurrency.

Rejected: Deploying automatically on push or from another branch.

Validation: Lint, format, typecheck and all 751 tests passed. No VPS deployment
was triggered.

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

Validation: Lint, typecheck, Prettier on edited Markdown files, and all 43
existing tests passed. Repo-wide format check still flagged 16 untouched CRLF
files.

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

Validation: Lint and typecheck passed; changed files formatted. HTTP/unit suite
was 48 passed / 182 failed (230 total, 0 skipped; 43 PA2 tests passed) because
the create-lab route is not implemented yet.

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

Validation: `npm ci`, lint, typecheck, `npm audit --omit=dev` (0 findings), and
all 7 PostgreSQL integration tests passed; applied `001_lab_foundation.sql`
locally with volume-retain check. HTTP/unit suite remains 48 passed / 182 failed
(230 total, 0 skipped); no remote CI or VPS claims. See
[database setup](docs/database.md).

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

Validation: Lint, typecheck, and all 19 PostgreSQL integration tests (12 new)
passed; changed files formatted. HTTP/unit suite remains 48 passed / 182 failed
(0 skipped) before route wiring; no VPS changes.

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

Validation: `npm ci`, lint, both typechecks, both builds, 19 PostgreSQL tests,
43 PA2 tests, and local `/api` proxy smoke passed (HTTP suite still 48/230
baseline, 0 skips). Changed files formatted; no remote CI or VPS claims.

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

Validation: Lint, format:check, both typechecks/builds, all 244 HTTP/unit tests
(13 new auth), and 28 PostgreSQL tests passed; local browser QA (ports
3300/5174) verified login, lab creation, and logout. No live model calls or
remote CI/VPS claims.

Rejected: No separate proposal rejected. No required checks were bypassed and no
test/eval expectations were loosened.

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

Validation: Lint, format:check, both typechecks/builds, all 278 HTTP/unit tests
(34 submission), and 38 PostgreSQL tests passed locally; applied migration 003
and ran local browser QA (ports 3301/5175) for TA lab creation and student
submission. Local evidence only; no remote CI or public deployment claims.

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

Validation: Lint, format:check, both typechecks/builds, all 320 unit/HTTP
tests (20 result, 22 orchestrator), and 53 PostgreSQL tests (15 worker) passed
with fake judges; applied migration 004 locally. No remote CI or VPS action.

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

Validation: Lint, format:check, both workspace typechecks, all 320 unit/HTTP
tests, and both `leetkob-judge:cpp17` Docker smoke tests (g++ 12.2.0, hardened
non-root container) passed; no test containers remain. DB tests not rerun; no
remote CI or VPS changes.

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

Changed: Added `docs/contract/sandbox.md`, sandbox policy/verdict types,
immutable image-ID enforcement, and `createSandboxJudge` with injected
`SandboxDriver`, stage wall timers, abort propagation, and finally-remove
cleanup. Expected output stays in trusted comparison code; tests (37
policy/verdict, 23 lifecycle) were written first (initial module-not-found
failure) and all 60 passed. Compares outputs by ASCII-whitespace-delimited byte
tokens; exit 137 is RE unless OOM is confirmed.

Corrections: No assertions were loosened; recorded the first 379/380 full-suite
result honestly before isolated 380/380 reruns.

Rejected: Shell interpolation, mutable image tags, host mounts/socket/env
forwarding, container reuse, exposing expected output, and guessing OOM from
exit 137. Real Docker driver, resource enforcement, and 9 attacks remain next.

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

Changed: Added `docker.cli.ts` (argv-only `spawn`, bounded stdin/stdout/stderr,
command timeouts, child reaping, allowlisted OS/Docker env only) and
`docker.containers.ts` (image-ID resolution, ownership labels, label-checked
full-ID removal, verified absence). Added `test:docker-containers` to Docker CI
to inspect container security flags and cancellation/descendant cleanup. Wrote
unit tests before implementation (initial module-not-found).

Corrections: Windows reported `EOF` instead of `EPIPE` on early stdin closure;
accepted `EOF`/`ECONNRESET` alongside `EPIPE` without loosening assertions, and
removed a redundant regex escape flagged by ESLint.

Validation: Lint, format:check, both typechecks/builds, all 405 unit/HTTP tests
(25 new), and both real Docker lifecycle checks passed; no test containers
remain. DB/image smoke suites not rerun; no remote CI run claimed.

Rejected: Shell interpolation, unbounded I/O, forwarding secrets, deleting by
name without ownership labels, and claiming attack-test proof before compilation
and attack suites are wired.

## 2026-11-23 — Real Docker compilation and per-test execution

Tool: Codex.

Asked for: Continue the Docker driver with source input, executable transfer and
real per-test execution after the CLI/container lifecycle layer.

Changed: Added root-owned `leetkob-limit` helper inside the judge image (cgroup
v2 CPU accounting, per-process CPU/file/core limits, `PR_SET_DUMPABLE=0`,
reserved exit-code mapping) and `docker.driver.ts` (stdin source to `g++`,
bounded ELF transfer via `docker exec` byte streams into fresh per-test
containers without writing executables on host or passing expected output).
Added `npm run test:sandbox` (12 Docker cases covering AC/CE/WA/RE/TLE/MLE/OOM)
to Docker CI; unit tests were written first.

Rejected: Using `docker cp` on tmpfs mounts (per Docker docs), shell
interpolation, host mounts/secrets, host ELF execution, guessing MLE from exit
137, and treating student exit codes as trusted metadata.

Validation: Lint, format:check, both typechecks/builds, all 421 HTTP/unit tests
(16 new driver), both image/lifecycle checks, and `npm run test:sandbox` (12
Docker cases) passed; no test containers remain. DB suites not rerun. Remaining:
9 adversarial attack submissions, orphan reconciliation, and worker CLI wiring.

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

Validation: Lint, format:check, both typechecks/builds, 432 HTTP/unit tests, 53
PostgreSQL tests, all 9 sandbox attack tests on the rebuilt image, 4 worker
integration tests, and orphan cleanup passed. No live model calls or remote
CI/VPS claims.

Remaining: hard rules, model/schema/timeout checks, TA review and publication,
one-command checker, dev-set evaluation and public deployment. No VPS change,
remote publication, paid model call or submission tag was performed.

## 2026-11-23 — Syntax-aware hard rules after Accepted

Tool: Codex.

Asked for: Continue with hard rules after the actual Docker judge returns AC.

Changed: Added syntax-aware hard-rule contract and tests first (initial
module-not-found failure), then added a libclang 14 Python AST extractor inside
the judge image (compile-policy container) to resolve calls, namespaces, aliases,
and macros while ignoring comments, strings, and unused includes. Hooked
Accepted-only checks into the worker and added migration 005 to store
`hard_rules` JSON atomically under fencing/lease locks; non-AC skips checks.

Rejected: Raw-text regex bans, treating any `sort` identifier as `std::sort`,
banning `<algorithm>` when used for `std::swap`, inferring deductions on parse
errors, or calling the model on hard-decided constraints.

Corrections: Fixed Windows UTF-8 PDF extraction and updated the migration
manifest/probe from 005 to 006 without weakening any DB assertions.

Validation: Lint, format:check, both typechecks/builds, 467 unit/HTTP tests, 56
PostgreSQL tests, 9 Docker AST cases, 5 worker integration cases, both image
checks, and all 9 sandbox attacks passed; rebuilt local image and applied
migration 005 locally. No live model calls or remote CI/VPS claims.

## 2026-11-23 — Gemini semantic adapter with schema, evidence and deadlines

Tool: Codex.

Asked for: Implement semantic constraint checking after Accepted and hard rules.
The user selected Gemini after discussing API credentials. No real API key was
provided or requested in chat, and no real-provider call was authorized/executed.

Changed: Added semantic contract and fake-provider tests first (initial missing
module failure). Only semantic constraints enter the adapter; hard-decided ones
bypass it and `MODEL_OFF=1` (default) emits `unsure/model-off` with no network
calls. Added the fixed-endpoint Gemini `generateContent` adapter with structured
JSON output, 2048-token cap, header+body deadlines, redirect rejection, and
strict schema/evidence checks (invalid/timeout -> `unsure`). Extended the Clang
helper to strip comments before sending numbered code, blocking known email
identity leaks. Added migration 006 for private semantic snapshots and atomic
per-lab call allowances (app role cannot delete counters).

Rejected: Using app subscriptions as API keys, switching providers silently,
parsing free text, sending hard-decided constraints, treating `unsure` as a
deduction, and live unit-test calls.

Corrections: Captured narrowed statement strings before mapping to fix a TS
check, moved disposable allowance cleanup to the DB owner role (asserting app
deletion fails), and bumped the migration manifest/probe to 006/007.

Validation: Lint, format:check, both typechecks/builds, 503 unit/HTTP tests
(loopback `fetch` stand-in for 429/timeout), 58 PostgreSQL tests, 4 Docker
comment-removal cases, 9 AST cases, and 6 Docker/PostgreSQL worker cases passed;
rebuilt local image and applied migration 006 locally. No live model calls or
remote CI/VPS claims.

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

Changed: Added PA3 review contract/tests first, then wired PostgreSQL TA
queues, detail/all-pairs views, and explicit `pass`/`violation` decision
endpoints (rechecking role/class ownership on read/write; blind-grading excludes
student identity from queue/detail). Migration 007 adds per-result random seeds
for stable `ceil(10%)` pass sampling, separate human decisions, and append-only
audit events fenced by `expectedRevision` and `expectedVersion`. Added the TA UI
and PostgreSQL review tests to DB CI.

Rejected: Returning PA2 demo fixtures in prod, resampling on GET, turning
proposals into marks, accepting `unsure` decisions, trusting client actor/role,
and overwriting concurrent TA decisions.

Corrections: Fixed arrow-function type syntax and Express param types, updated
disposable DB `TRUNCATE` and migration manifest/probe (007/008), and
constrained CSS grid/fieldset widths after the 390px mobile overflow check.

Validation: Lint, format:check, both typechecks/builds, 521 unit/HTTP tests, 68
PostgreSQL tests (10 new TA-review), PA2 HTTP contracts, 6 Docker/PostgreSQL
worker cases, and local headless Chrome (login, queue/detail, decisions, audit,
390px layout) passed; applied migration 007 locally. No real model or student
data used.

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

Validation: Lint, format:check, both typechecks/builds, 542 unit/HTTP tests, 75
PostgreSQL tests, 6 Docker/PostgreSQL worker cases, and headless Chrome
layout/polling checks (320–1440px, synthetic API) passed. No screenshots, live
model calls, or student data used.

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

Validation: Lint, format:check, both typechecks/builds, 579 unit/HTTP tests (8
persistence), 85 PostgreSQL tests, and headless Chrome reload/logout checks
passed. No screenshots, live model calls, or public deployment changes.

## 2026-11-24 — Fix login input text overlap with leading icons

Tool: Antigravity.

Asked for: Fix login form inputs where email and password text collided with the leading input icons.

Changed:

1. Input padding specificity fix (`global.css`, `LoginPage.tsx`): Resolved CSS specificity issue where `input:not([type="checkbox"]):not([type="radio"])` (specificity 0,2,1) was overriding `.input-with-icon input` (specificity 0,1,1) with `padding: 12px 14px`, causing text to overlap the absolute-positioned icons at `left: 14px`. Added `.input-with-icon input:not([type="checkbox"]):not([type="radio"])` with `padding-left: 44px !important` and `padding-right: 44px !important`, and added inline padding safety to email and password inputs in `LoginPage.tsx`.

Rejected: Removing decorative form input icons.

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

## 2026-11-29 — Frontend dark mode theme, scrollbar styling, and admin user/class creation

Tool: Antigravity.

Asked for: Add class-based dark mode across the frontend (including sidebar, overview, and lab detail surfaces), refine the vertical scrollbar and problem statement textarea height (`rows={12}`), and add admin capabilities to create new user accounts and classes.

Changed:

- Dark mode & UI refinements: Added `ThemeProvider` (`apps/frontend/src/config/ThemeProvider.tsx`), `ThemeToggle` (`apps/frontend/src/components/ui/theme-toggle.tsx`), inline FOUC-prevention script in `apps/frontend/index.html`, Tailwind v4 `@custom-variant dark` tokens and dark overrides in `apps/frontend/src/styles/global.css`, slim custom scrollbar rules, and increased `#lab-statement` to `rows={12}` (`min-h-[260px]`) in `apps/frontend/src/features/labs/pages/LabsPage.tsx`.
- Admin create user (`POST /admin/users`): Added `CreateAdminUserInput`, `conflict` (`409`) handling, `validateCreateUserBody`, `createUser` repository method using `hashPassword` (bcrypt), contract tests in `apps/backend/tests/admin-users.contract.test.mjs`, and frontend form/hook in `AdminUsersPage.tsx`.
- Admin create class (`POST /admin/classes`): Added `CreateAdminClassInput`, `createClassInput` validation (`^class-[a-z0-9][a-z0-9-]{0,59}$`), `createClass` repository method, contract tests in `apps/backend/tests/admin-classes.contract.test.mjs`, and frontend form/hook in `AdminClassesPage.tsx`.

Rejected: Allowing non-admin roles or invalid `classId` slugs, or storing plaintext passwords.

Validation: Ran `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run build:frontend`, and `npm run test` (`754/754` pass, `0` fail).

---

## PA4 — Eval, guardrails, human gate and red-team

### 2026-11-30 — PA4 own eval cases, CI eval-gate, and checker prompt/evidence fixes

Tool: Antigravity.

Asked for: Expand `eval/own` to at least 10 labelled/tagged cases, configure `CODEOWNERS` and a live-model `eval-gate` CI check, fix CI failures observed on PR #10, and draft `PA4.md` and `SELF_ASSESSMENT_REPORT.md` for PA4.

Changed:

- Added 6 labelled C++17 cases (`s06.cpp`–`s11.cpp`) and updated `eval/own/labels.jsonl` (11 solutions, 22 pairs covering `trap`, `disguised`, `injection`) before any checker changes.
- Added `.github/CODEOWNERS` and live-model `eval-gate` job in `.github/workflows/ci.yml` (using repository secrets and skipping fork PRs safely), plus `ownCases.length - 1` dynamic expectation in `apps/backend/sandbox/checker.smoke.mjs`.
- Updated `modelInstructions` in `apps/backend/src/checker/gemini.provider.ts` (independent constraint evaluation, standard container RAII rule, verbatim ascending evidence, empty `evidence: []` for `pass`/`unsure`) and CI pacing (`MODEL_TIMEOUT_MS=60000`, `CHECKER_REQUEST_INTERVAL_MS=5000`) after PR #10 `eval-gate` failed with `1 wrongful deduction` and `22 evidence-mismatch`es.
- Drafted `PA4.md` (with `Where we stop it`, blocked PR #10, fork handling, and model host `api.xah.io`) and updated `SELF_ASSESSMENT_REPORT.md` to the PA4 rubric.

Rejected: Editing `eval/official` files or `labels.jsonl`, using `continue-on-error` in `eval-gate`, or tuning prompts to dev-set problem names.

Validation: `npm run lint`, `npm run typecheck`, `npm run test` (`754/754` pass), `npm run test:checker` (after `checker.smoke.mjs` fix), and PR #10 `eval-gate` passed on commit `ce15a43`.
