# LeeTKOB / Lab-Grader

React + TypeScript frontend and Express 5 + TypeScript backend in one npm
workspace. The backend is organized by business modules. See
[architecture](docs/architecture.md) for the directory map and module boundaries.

## Development

Use Node.js 22.12+ (within Node 22) and npm. Install all workspaces from the root
with `npm ci`; keep one root lockfile.

For a fresh checkout, create local configuration:

```powershell
Copy-Item .env.example .env
```

Add an uncommented `LAB_GRADER_DEMO=1` line in `.env` to enable the synthetic demo data.
The application automatically reads `.env` from the working directory for both
`npm run dev` and `npm start`. Existing shell environment variables take priority.
The file is optional; without it, defaults and shell variables apply.
Git ignores `.env`; commit only the `.env.example` template.

```sh
npm run dev
npm run dev:frontend
npm run build
npm start
```

Run the backend (`npm run dev` or `npm run dev:backend`) and frontend
(`npm run dev:frontend`) in separate terminals from the repository root.
Or, after database setup and `npm run judge:build`, start all three local
processes (backend, frontend and worker) in one terminal:

```sh
npm run dev:all
```

Stop any separately running local backend, frontend and worker before using this
command to avoid port conflicts or an extra worker consuming queued jobs.
Ctrl+C stops the group; if any process exits, the other two are stopped too.
On Windows, concurrently terminates child process trees forcibly. An active job
can remain leased until recovery, and its sandbox can remain until scoped expiry
cleanup on worker restart. This launcher does not guarantee graceful Docker
cleanup on Windows. `npm run dev` continues to start only the backend.
The launcher starts neither PostgreSQL nor Docker and configures no VPS service.

The backend listens at `http://127.0.0.1:3000`; `PORT` overrides the port.
The frontend uses `http://127.0.0.1:5173` and proxies `/api/` to the unchanged
backend URLs. Login/logout and TA lab creation are connected to the API; the
student submission intake now commits source and a durable judge job together.
The separate worker now claims queued jobs and judges C++17 in Docker, with lease
recovery and bounded retries. Accepted submissions then run syntax-aware hard
rules. Gemini semantic checking is implemented with schema/evidence/timeout
guards and defaults to model-off. The TA queue now reads PostgreSQL proposals and
stores audited human decisions. Public deployment remains pending.
Backend `.env` loading resolves the root file independent of workspace cwd.
Authentication uses PostgreSQL sessions when DATABASE_URL is configured. Run
migrations and seed accounts below, then use the login page. To explore the old
synthetic PA2 queue, set `LAB_GRADER_DEMO=1` in `.env` and run:

```powershell
npm run dev
```

In a second terminal:

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3000/labs/lab-01/review-queue?page=1&pageSize=20" -Headers @{ Authorization = "Bearer demo-ta" }
```

`demo-ta` is a public demo credential for synthetic data only. Stop the server
with Ctrl+C. Set `LAB_GRADER_DEMO=0` in `.env` to disable demo mode on the next run.
See [the review queue contract](docs/contract/review-queue.md) for schema, errors,
permissions, pagination, implementation boundaries and the CI break procedure.

## PostgreSQL for PA3

Database setup, generated secrets, migrations and VPS commands are documented in
[the PostgreSQL guide](docs/database.md). Start locally with:

```sh
npm run db:init
npm run db:up
npm run db:migrate
npm run db:seed
npm run db:check
npm run test:db
```

The create-lab endpoint is implemented with PostgreSQL persistence and contract
tests. The HTTP entry point loads root `.env` and `.env.database` and wires
`DATABASE_URL` to the app-role repository and database session authenticator.
Generated test passwords are in ignored `.secrets/test-accounts.json`; do not
commit/share that file or include it in a submission zip. Seed creates one admin,
two TAs in different classes and two students in the first TA's class. TA1 also
belongs to class-pa3-c (three seeded classes in total). Reruns do
not rotate passwords. demo-ta remains a PA2 review-only synthetic token. Browser
credentials survive reload in per-tab sessionStorage; /auth/me verifies current
identity before the page opens. Expiry remains one hour after login. See the
[authentication contract](docs/contract/auth.md).
See [the create-lab contract](docs/contract/create-lab.md) for request/response.

## Browse classes and lab statements

After login, students open **Lớp học** to see their enrolled classes, then
**Vào lớp** → **Xem đề bài** → **Nộp bài này**. `/labs` also lists labs across
all their classes. Lab details include the statement, declared constraints and
per-constraint deductions, opening/deadline and execution limits. Future labs
are hidden from students; closed labs remain readable but have no submit link.
The submission form links back to the lab statement and constraints.

TAs open **Lớp học** to see assigned classes and their actual student/TA/lab
counts. **Bài lab** lists labs in those classes, including future labs;
**Chỉ lab tôi tạo** filters by creator. **+ Tạo bài lab** opens `/labs/new`,
preselecting the class when launched from a class page. After creation, share
the lab-detail link; students read the assignment before opening the submission
form. TA lab details link to the existing review queue.

Lists read PostgreSQL rather than demonstration data, paginate with **Xem thêm**,
and enforce current database roles/memberships. Public detail responses never
include private test inputs/outputs or constraint-review proposals. No migration
is required. Restart the backend and frontend to load these routes. Account
creation remains separate. Admin TA assignment is described below. Assigned TAs can
manage enrollment from their class details as described below. See
[the catalog contract](docs/contract/catalog.md).

## Add an existing student to a class

Sign in as the assigned TA → **Lớp học** → **Vào lớp** → **Danh sách sinh viên**.
Enter the email of an existing student account and click **Thêm sinh viên**.
The roster and class count refresh after success. An already-enrolled account is
reported without a duplicate; missing accounts and TA/admin accounts cannot be
added. Example: TA1 can open class-pa3-c and add student1@leetkob.test. This adds
class membership, giving the student access to that class's opened labs.

Only the currently assigned TA may read or modify this roster. Students do not
see other members' identities or the enrollment form. Lists paginate with
**Xem thêm**. Backend authorization, bounded input and transaction/role locks are
specified in [the class-student contract](docs/contract/class-students.md).
Restart the backend to load the new roster store/router. No migration is needed;
the existing class_memberships table is reused.

## Assign an existing TA to a class (admin)

Sign in as admin → **Phân công trợ giảng** → choose a class with
**Quản lý trợ giảng**. Enter an existing TA account's email and click
**Thêm trợ giảng**. The assigned-TA roster and count refresh after success;
repeating the assignment reports that the TA is already assigned. A class may
have multiple TAs, and a TA may be assigned to multiple classes. Accounts with a
student/admin role and missing accounts are rejected; assigning does not change
roles or create accounts. Creating new classes is separate from this feature.

The page is at `/admin/classes`; class details use `/admin/classes/{classId}`.
Only admins see its navigation entry. Backend endpoints independently verify
the current database role, including stale sessions, and lock both admin/TA
roles during the transaction. The existing TA/student catalog permissions are
unchanged. See [the admin assignment contract](docs/contract/admin-class-tas.md).
Restart the backend to load the new store/router; no migration is needed.

`npm run test:db` includes real PostgreSQL assignment, rollback, pagination and
concurrency checks on disposable databases. Optional `npm run test:admin-ui`
launches isolated Vite and headless Chrome against a synthetic loopback API;
it checks admin/role gates, assignment, duplicates, errors and mobile layout
without screenshots or live model calls. Set CHROME_PATH if Chrome is installed
outside the usual Windows/Linux paths. It does not use existing app services.

## Try student submission locally

1. Start Docker and run `npm run db:up`, `npm run db:migrate`, then
   `npm run db:seed` if accounts have not been seeded.
2. Run `npm run dev:all`, or start the backend, frontend and worker in separate
   terminals. Restart an existing
   backend process to load the new submission router and database adapter.
3. Sign in as TA1, create an open lab in class-pa3-a, and copy its displayed lab
   ID or submission link.
4. Sign out, sign in as student1 or student2, then open **Bài nộp** (or follow the
   shared link). Paste the lab ID and C++17 source, or select a UTF-8 file, at most
   64 KiB. Submit once and keep the returned submission ID.
5. The page checks status every two seconds until judging finishes or a request
   fails. A completed submission shows AC/WA/TLE/MLE/RE/CE and each test verdict
   (CE runs no tests). Use **Tra cứu ngay** with the saved submission ID to
   reload results or resume after a connection error. Another student's result
   is not accessible. Reload restores an active session after server verification.

POST `/labs/{labId}/submissions` returns 202 only after the original source and
unique `judge_jobs` row commit together. GET `/submissions/{submissionId}` returns
only the submitting student's safe receipt and, once completed, validated overall
and per-test verdicts. Private test data and constraint reviews are excluded. See
[the submission contract](docs/contract/submissions.md) for the complete policy,
including FAQ references and deadline boundaries.

Local submission processing needs three running processes: frontend, backend
and a separate judge worker. The backend only queues jobs; Docker being up does
not start the worker. `npm run dev:all` includes it; when starting processes
separately, keep `npm run worker:dev` running
in its own terminal. Do not resubmit to restart judging. After a new receipt is
received, the page scrolls to it; **Xem biên nhận và kết quả** returns to that
panel from the editor.

Start the worker in another terminal after configuring the database:

```sh
npm run judge:build
npm run worker:dev
```

For compiled production code, run `npm run build` then `npm run worker`. To process
at most one eligible job, use `npm run worker:dev -- --once`. Docker and Linux
cgroup v2 CPU accounting are required. The optional `JUDGE_IMAGE` selects a local
trusted image; startup validates it before claiming jobs. Ctrl+C stops claiming
and removes active containers. Restarting recovers expired leases.

The worker stores internal judge results and the receipt can become `completed`;
this means judging finished, including WA or CE. Student APIs expose only test
verdicts, never private test input/output, diagnostics, constraint proposals or
grades. Constraint feedback still requires TA review and publication. Hard-rule proposals and exact
source evidence are stored internally in `judge_results.hard_rules`; semantic
constraint IDs enter the bounded Gemini step. Semantic proposals and sanitized
call logs are stored in `judge_results.semantic_review`. The TA reviews them in
the queue described below; publication is subsequent work. See [the worker contract](docs/contract/worker.md).
Database and worker integration tests use random disposable databases.
The screenshot in
`docs/evidence/pa3-local-submission-queued.jpg` shows local intake, not deployment
or CI evidence.

## Gemini semantic checking (Google or CKEY)

No key is needed for `MODEL_OFF=1` (the default), hard rules or tests. Semantic
constraints receive unsure/model-off and no provider connection is opened.
The worker and host checker support Google's generateContent API and Gemini
through CKEY. Configure only the ignored root `.env` when ready to enable calls.
For Google directly:

```dotenv
MODEL_OFF=0
MODEL_PROVIDER=gemini
GEMINI_API_KEY=<your API key>
GEMINI_MODEL=<a model ID available in your AI Studio project>
MODEL_TIMEOUT_MS=15000
MODEL_LAB_CALL_LIMIT=200
```

Create the API key in [Google AI Studio](https://aistudio.google.com/apikey).
A Gemini app subscription is separate from API configuration. Choose a model
that supports generateContent and structured JSON output; no model is silently
selected or upgraded.

For the user's selected Gemini route through CKEY instead:

```dotenv
MODEL_OFF=0
MODEL_PROVIDER=ckey
CKEY_API_KEY=<your CKEY API key>
CKEY_MODEL=dungcsnd113/gemini-flash-3.8
MODEL_TIMEOUT_MS=30000
MODEL_LAB_CALL_LIMIT=200
```

CKEY uses the fixed `https://api.xah.io/v1/chat/completions` endpoint and Bearer
authentication, following its [setup documentation](https://ckey.vn/vi/llm-api/setup).
This is an OpenAI-compatible request format for the selected Gemini model; no
OpenAI key/account is needed. CKEY requires the exact owner/model ID and its own
key. Google Free-tier quotas/prices do not describe CKEY billing. Set provider
spending controls in your account; the application call allowance is not a
monetary cap. Strict JSON schema is requested and local validation still applies;
an unsupported route fails closed without retries or a model/provider fallback.

Restart your existing worker (or `npm run dev:all`) after environment changes.
Do not start a second worker just to reload configuration.
Never put the key in `VITE_*`, Git, screenshots, logs or the execution sandbox.

Each semantic constraint gets one bounded call after hard rules. Comment tokens
are removed inside Docker, known identity leakage blocks the call, and raw
provider errors are reduced to fixed reasons. Invalid schema, mismatched evidence,
timeouts and provider errors become private unsure proposals. Only exact original
evidence lines are accepted. No mark is published. See the
[semantic contract](docs/contract/semantic-checker.md) for the precise boundaries.

The durable per-lab call allowance includes failed calls and survives restart.
It is a request limit, not a monetary cap; check provider quotas/billing before
live use. Token counts, provider response IDs and elapsed time are recorded when
actually returned. A partial Gemini 3.6 Flash Free-tier dev run is committed below;
timeouts and provider quota prevented complete semantic coverage. Token-price
arithmetic is recorded separately from an invoice, which was not accessed.

## Review real submissions as TA

Run `npm run db:migrate` after updating this checkout, then restart the API and
frontend. Sign in as the TA assigned to the lab's class. Open **Hàng chờ duyệt**,
paste its lab ID and press **Mở lab**. A newly created lab also provides a link to
this page. Review data survives API/worker restarts; no model call is triggered
by opening the queue.

The queue shows only each student's latest counted AC submission, with every
violation/unsure and a stable random sample of ceil(10% of pass pairs). A newer
pending or non-AC submission suppresses the student's old AC review. Missing or
stale reports appear as unsure for manual review. The **Tất cả ràng buộc** tab
also exposes unsampled passes and previously completed decisions to the assigned TA.

Select an item to read original code, proposed evidence and the TA-set deduction.
Explicitly choose **Đạt** or **Vi phạm**, enter a reason, and for a violation select
at least one exact source line before saving. The server verifies role/class,
current counted submission, proposal revision and decision version again. On a
stale review, use **Tải lại chi tiết**. Each successful save appends actor/time,
previous verdict and the decision to audit history; it leaves the original
proposal intact. No student mark is calculated or published here.

See [TA review API and sampling contract](docs/contract/ta-review.md).
Migration 007 adds the durable random seed, review_decisions and append-only
review_events. Existing judge reports become readable immediately, without
rerunning Gemini. API/SQL tests use disposable local databases and synthetic
reports; the headless browser check uses synthetic authentication with real
PostgreSQL, not live student data or model calls.

## Standalone checker and eval

The same hard-rule and semantic services used by the worker can read any dataset
with the official layout. This is an offline evaluation entry point; normal
student submissions continue to come from PostgreSQL. The checker never reads
labels or test outputs. The unchanged official dataset is in `eval/official`,
exported from revision `552c811`; five own labelled cases (including traps and
injection) are separate in `eval/own`.

From the repository root, with Docker running and the judge image built:

```powershell
npm run judge:build
New-Item -ItemType Directory -Force output/checker
$env:MODEL_OFF = "1"
npm run checker -- --data eval/official --predictions output/checker/dev-off.jsonl
node eval/official/eval.mjs --data eval/official --predictions output/checker/dev-off.jsonl --json output/checker/dev-off.eval.json
```

Use a new output filename for each run. Generation exits 0 when complete, 2 for
input/infrastructure errors, or 3 when the provider blocks the run; the
separate scorer exits 0 for thresholds met, 1 for thresholds missed, or 2 for
invalid input. Model-off deliberately returns unsure on semantic constraints, so
an accuracy exit of 1 is expected and is not an invalid predictions file. PA3
requires honest reporting; the full accuracy gate belongs to PA4.

Build the standalone model-off image without needing a Docker socket inside it:

```sh
docker build -f docker/checker/Dockerfile -t leetkob-checker:pa3 .
```

PowerShell example (use a new output filename):

```powershell
$dataset = (Resolve-Path eval/official).Path
$output = (Resolve-Path output/checker).Path
docker run --rm --network none --memory 512m --memory-swap 512m --pids-limit 32 --cpus 1 --read-only --cap-drop ALL --security-opt no-new-privileges=true --tmpfs /work:rw,nosuid,nodev,noexec,size=64m,mode=0700,uid=65532,gid=65532 --mount "type=bind,source=$dataset,target=/data,readonly" --mount "type=bind,source=$output,target=/output" -e MODEL_OFF=1 leetkob-checker:pa3 --data /data --predictions /output/docker-off.jsonl
```

On Linux, make output writable by your current non-root user and run as that user
so the mode-0600 output files remain readable on the host:

```sh
mkdir -p output/checker
timeout 10m docker run --rm --network none --memory 512m --memory-swap 512m \
  --pids-limit 32 --cpus 1 --read-only --cap-drop ALL \
  --security-opt no-new-privileges=true --user "$(id -u):$(id -g)" \
  --tmpfs "/work:rw,nosuid,nodev,noexec,size=64m,mode=0700,uid=$(id -u),gid=$(id -g)" \
  --mount "type=bind,source=$(pwd)/eval/official,target=/data,readonly" \
  --mount "type=bind,source=$(pwd)/output/checker,target=/output" \
  -e MODEL_OFF=1 leetkob-checker:pa3 \
  --data /data --predictions /output/docker-off.jsonl
```

The checker image parses C++ without executing it and accepts only model-off
mode. Do not pass credentials into it. A live evaluation uses the host CLI and
separate Docker sandboxes: explicitly configure MODEL_OFF=0, the provider/key/model
settings above and model limits in the invoking environment (or use Node's explicit
--env-file option). The CLI does not automatically load .env or database settings.
No live evaluation is performed by tests. The per-problem CLI call allowance is
per invocation; rerunning consumes a new allowance. Provider billing limits are
still separate.

Each run also writes `.calls.jsonl` and `.report.json` sidecars alongside the
prediction filename. Model-off has zero calls. Live call logs contain sanitized
inputs, returned provider IDs/model/tokens and timings; cost is null until measured
separately, not an estimate. Generated local outputs under `output/checker` are
ignored; explicitly reviewed evidence can later be committed under `eval/runs`.

`npm run checker:build` builds the same image. `npm run test:checker` checks real
network-disabled Docker output against the unmodified scorer, hard-rule pairs,
the host adapter and acceptance of all five own cases. The checker-model-off CI
job runs these checks, including on the pa3 tag. This job verifies the model-off
contract; it is not the PA4 real-model accuracy gate. See
[the checker contract](docs/contract/checker.md).

The measured model-off run is committed under
[eval/runs/model-off-2026-11-24](eval/runs/model-off-2026-11-24): 47 solutions,
102 pairs, zero provider calls and zero missing predictions. The unchanged scorer
reports 0 wrongful deductions, 15/37 violations caught (40.54% recall) and 47/102
unsure (46.08%). All 55 ban-list pairs match their labels; the 47 semantic pairs
remain unsure. Generation exits 0 and scoring exits 1 because the full recall and
unsure thresholds are not met in model-off mode. Predictions, empty calls log,
decision reasons, full scorer report/summary and exact Docker arguments are
included. This is offline evidence, not a real-model dev-set run.

The user-executed CKEY real-model run is committed under
[eval/runs/ckey-2026-11-24](eval/runs/ckey-2026-11-24), using
`dungcsnd113/gemini-flash-3.8`: 47 solutions, 102 pairs, 0 wrongful deductions,
36/37 violations caught (97.30% recall), 1/102 unsure (0.98%) and no missing pairs.
Rescoring with the unchanged official evaluator exits 0 (PASS). Of 47 attempted
semantic calls, 46 have validated model decisions and returned provider request
IDs. The remaining `sort-merge/s06 C2` call timed out after approximately 30 seconds
and remains unsure, with no fabricated usage. This is a passing evaluation with
one timeout, not a claim that all requests succeeded or that all PA3 work is done.

The five own cases also passed: 10 pairs, 0 wrongful, 4/4 violations caught and
0 unsure. Their separate artifacts are under
[eval/runs/ckey-own-2026-11-24](eval/runs/ckey-own-2026-11-24).
Both archives preserve the original predictions, call log, report and score
summary byte-for-byte, with SHA-256 manifests and independent rescoring outputs.
run.json records archive provenance and observed usage; actual CKEY charges are
unknown and Google Free-tier pricing is not applied. No model was called while
archiving. Earlier failed Google runs and the failed local CKEY attempt were
removed from active result folders at the user's request; their historical
failures are not presented as passing evidence. Recursive deletion was blocked
by automatic review, so the removed runs remain only in ignored
`.backups/failed-eval-2026-11-24` and earlier Git history. The model-off baseline is retained separately above.

CHECKER_REQUEST_INTERVAL_MS spaces request starts outside the timeout and
CHECKER_PROGRESS=1 prints counts. Permanent provider HTTP errors close the CLI
allowance and produce exit 3 after saving results. These guards do not change
worker/provider billing or automatically retry a failed request.

### Run a live evaluation yourself (PowerShell)

Use a dedicated terminal for evaluation. The following environment overrides
affect that terminal and its children; they do not edit .env or change existing
worker processes. Close the evaluation terminal afterward. Keep the key only
in ignored .env. Choose the provider configuration above before running; these
commands do not select a model automatically.

For the earlier direct-Google configuration, the API suggested gemini-3.5-flash-lite; its
[official model page](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)
lists Free tier and structured outputs. Generation access for this account has
not been verified. A successful metadata GET alone is not proof of generation
access. The 30-second timeout below is a bounded proposal for manual testing;
the default remains 15 seconds and the supported maximum is 60 seconds.

```powershell
Set-Location D:\WebAdvance\Lab-Grader
# Docker must be running. Build the judge image if it is not present/current.
npm run judge:build

$env:MODEL_OFF = "0"
# Provider, key and model come from .env (see the Google/CKEY configuration above).
$env:MODEL_TIMEOUT_MS = "30000"
$env:CHECKER_REQUEST_INTERVAL_MS = "13000"
$env:CHECKER_PROGRESS = "1"

$runDir = Join-Path "output/checker" ("manual-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $runDir | Out-Null
node --env-file=.env --import tsx apps/backend/src/checker/dataset.cli.ts --data eval/official --predictions "$runDir/predictions.jsonl"
$checkerExit = $LASTEXITCODE
Write-Host "Checker exit code: $checkerExit"

if (Test-Path -LiteralPath "$runDir/predictions.jsonl") {
  node eval/official/eval.mjs --data eval/official --predictions "$runDir/predictions.jsonl" --json "$runDir/eval-summary.json"
}
```

For a shorter initial check, replace `--data eval/official` with `--data eval/own`
and use a new output filename; the five own cases have passed real sandbox tests.
Use the matching `--data` folder when scoring. This still uses live model quota.

Progress shows validated outcome counts and the number of provider response IDs.
Repeated timeout/provider-error with zero response IDs is not success. A blocked
status is also in predictions.jsonl.report.json; fix the selected model, access,
request settings or quota before another run. Do not blindly repeat HTTP 404/429.
The report's providerDiagnostics separates HTTP status from allowlisted network
codes (for example UND_ERR_CONNECT_TIMEOUT). Inspect it without printing the key:

```powershell
$report = Get-Content "$runDir/predictions.jsonl.report.json" -Raw | ConvertFrom-Json
$report.providerDiagnostics | Format-Table
```

HTTP 200 alone does not establish a valid model decision; check outcomes too.
Model-off keeps semantic unsure without opening a provider connection. A scorer
exit of 1 records missed accuracy thresholds; never edit labels or predictions
to change that result. Successful generation and passing accuracy are separate.

## Quality checks

The C++17 compiler image is available as the first sandbox step. Build with
`npm run judge:build` and verify with `npm run test:judge-image` (Docker required).
See [judge image setup and scope](docs/judge-image.md). The separate worker uses
the Docker sandbox driver to compile and run queued submissions.
The [sandbox contract](docs/contract/sandbox.md) now defines the container policy,
verdict mapping and lifecycle core, covered by fake-driver unit tests. The real
Docker driver has separate opt-in checks: run `npm run test:sandbox` after building
the image. These exercise compilation, executable transfer, test verdicts,
resource exhaustion and cleanup. `npm run test:attacks` runs nine dedicated C++
attack submissions; `npm run test:orphans` checks scoped orphan cleanup.
`npm run test:worker-docker` checks actual HTTP intake, PostgreSQL, the standalone
worker and Docker, including forced-kill recovery and graceful shutdown. These
commands run in CI; no remote CI result is claimed by local verification.
`npm run test:hard-rules` runs actual libclang checks in Docker, including own
namespace, comment/string/header traps, aliases, macros and physical evidence
line mapping. See [hard-rule semantics and limitations](docs/contract/hard-rules.md).
`npm run test:source-preparation` checks real comment-token removal in Docker.
Unit tests also exercise Gemini serialization and a loopback HTTP stand-in with
quota errors and a stalled response body. No live provider is used in tests.
The bounded CLI and owned create/remove layer now have additional unit coverage
and real Docker lifecycle checks: run `npm run test:docker-containers` after
building the image. This checks actual policy settings and whole-container
removal, not adversarial C++ execution.

Run the same four commands locally as in GitHub Actions:

```sh
npm run lint
npm run format:check
npm run typecheck
npm run test
npm run build
```

Use `npm run format` to apply formatting. Lint warnings fail the check.
Tests launch the real HTTP entry point with demo mode on/off and verify the review
queue contract over HTTP. No external service or database is needed. Both contract
and smoke tests run in the existing required `test` CI job.
Typecheck and build cover both apps. Output is `apps/backend/dist/` and
`apps/frontend/dist/`. Root `npm start` runs the compiled backend;
`npm run preview:frontend` previews the frontend build locally.

## CI and branch protection

CI runs on every pull request and on pushes to `main` or the `pa2`/`pa3` tags, with checks named
`lint`, `format:check`, `typecheck`, and `test`.
An additional `database` job checks migrations and real PostgreSQL integration.
A separate `build` job checks both application builds. Frontend configuration may
contain public API URLs, never database credentials or model keys.

Production deployment is manual: after the workflow change is merged into
`main`, open GitHub **Actions → CI → Run workflow**, select **main**, and run it.
All CI jobs must succeed before `deploy-production` starts. Pushes, pull requests,
tags and manual runs on other branches do not deploy. The `production`
environment needs the VPS SSH secrets and the VPS deployment script configured
separately; this workflow change does not provision them.

Branch protection is managed separately from the workflow. This refactor does
not change remote rules or claim passing remote checks. Historical PA2 merge-gate
evidence is recorded in [PA2.md](PA2.md).
