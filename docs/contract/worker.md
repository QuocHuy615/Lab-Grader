# Durable judge worker contract — version 1 (PA3)

Status: queue engine, Docker sandbox adapter and standalone worker CLI implemented.

Scope: queue claiming, lease recovery, retry limits, orchestration and one
effective stored judge result. Nine dedicated sandbox attacks run in Docker CI.
Fake adapters are test-only; no submitted
C++ is executed on the host. HTTP handlers continue to enqueue only.

## Process and data boundaries

`runWorker` runs outside the HTTP process, with an injected queue store and judge.
It handles one job at a time; multiple processes may run concurrently. It imports
no HTTP app/listener. The PostgreSQL store supplies only submission ID, original
source/language, execution limits and ordered private tests to the trusted judge
adapter. It supplies no student identity, database connection or model key.
The Docker adapter sends only source, executable bytes and testcase stdin into
containers; expected output and database/model credentials stay outside.

The intake endpoint and nonterminal student receipts remain unchanged. Completed
student reads expose only validated overall and per-test verdicts as specified in
[the submission contract](submissions.md). Full judge reports stay internal;
Gemini semantic proposals follow hard rules and never publish marks or expose
private test data or constraint reviews via student APIs. Follow [FAQ-02/03/08](../../specs/FAQ.md).
Delayed judging remains valid after the submission deadline; workers do not
reapply the submission window or count attempts by completion time.

## Claim and recovery

- One atomic transaction selects eligible jobs using `FOR UPDATE SKIP LOCKED`,
  then changes the selected job to `running` before returning its payload.
- Eligibility: `queued`, or `running` with an expired lease, with attempts < 3.
  Order by `created_at, job_id`. No long transaction surrounds judge execution.
- Increment attempts and assign a new random UUID claim token on every claim.
  The token is an internal fencing credential and must not be logged/returned by
  HTTP APIs. Do not confuse it with a student's bearer token.
- Lease default: 30 seconds, renewed every 10 seconds. PostgreSQL server time
  decides expiry. Renewal must match status/token and an unexpired lease;
  it cannot resurrect an expired or reassigned claim.
- At most 3 claims per job. Expired final claims are marked `failed` by subsequent
  polling. This bounded cleanup also uses SKIP LOCKED. Terminal jobs stay terminal.
- Worker failures/timeouts retry with a 1-second delay, then fail after attempt 3.
  Store only fixed reason codes (`judge-error`, `invalid-result`, `job-timeout`,
  `lease-expired`), never exception text, source, test I/O or secrets.

## Completion and fencing

The store locks the job, verifies its current token and lease, inserts one result
and marks the job `completed` in the same transaction. Unique submission/job
references prevent a second result set. Missing/expired/stale claims return false
without writing. The worker discards their output. A lost completion response may
cause another attempt but must not cause another effective result.

Judging is at least once; stored effective results are at most once per
submission. Stop/start recovery tests use disposable jobs and a fake judge. They
are evidence for queue semantics, not for actual C++ sandbox/judge correctness or
the complete PA3 nine-attack requirement.

## Judge input/output and validation

Judge signature: `(payload, AbortSignal) => Promise<JudgeResult>`.
Output root has exactly `verdict` and `tests`. Verdict is one of
`AC`, `WA`, `TLE`, `MLE`, `RE`, `CE`. Each test has exactly `position` (1-based
integer) and `verdict` (`AC`, `WA`, `TLE`, `MLE`, `RE`).

`CE` requires an empty test list. Other results require exactly one result for
each payload test, in position order, no missing/duplicate tests. Overall verdict
must be the first non-AC test verdict, or AC if all tests pass. No deductions,
constraint verdicts, evidence, compiler diagnostics, stdout or stderr belong in
this output. Malformed results are retryable infrastructure failures, never AC.

Validate at both orchestration and persistence boundaries. Store reconstructs the
safe shape before writing JSON; unrecognized fields cannot reach the database.
`completed` means a valid judge result exists (including WA or CE), not Accepted.
`failed` means infrastructure attempts were exhausted, not a student judge verdict.

After a validated AC result, the production worker loads the immutable source and
current ordered constraint text, then invokes the bounded Docker AST hard-rule
checker. This work stays within the job timeout/heartbeat. Non-AC results bypass
constraint checks. The separate constraint report is validated against original
evidence lines and a freshly loaded constraint snapshot at persistence; no
deduction or grade is stored. Expensive analysis runs outside the completion
transaction. Report storage and job/result completion are atomic and fenced.
See [hard-rule contract](hard-rules.md). Legacy/test judge completions may have
NULL reports; they are not evidence of a completed constraint review.

The same hook now invokes the semantic checker for semantic IDs only. Model-off
creates unsure without a provider call. Live Gemini calls receive comment-free,
identity-checked input and have an abortable deadline, strict local schema and
exact evidence validation. The worker stores a separate semantic_review snapshot,
sanitized call logs and provider metadata atomically with completion, validating
the current statement again. A persistent per-lab request allowance covers
retries/restarts. API keys stay solely in the trusted worker. See
[semantic checker contract](semantic-checker.md). This internal storage is not
itself a published grade. The [TA queue](ta-review.md) now reads the stored reports
without another model call and persists human decisions separately.

## Shutdown and operational errors

Default per-job wall budget is 30 minutes (100 tests at maximum 15-second wall
time plus compilation); tests may inject shorter budgets. Timeout aborts the
judge and records `job-timeout` only if the claim is still valid. Renewal failure
aborts judging and leaves recovery to expiry. Database errors propagate to the
process owner; never convert them to AC or log raw errors.

On SIGTERM/SIGINT the process owner aborts the worker signal: no new claims,
current judge is aborted, no new success/failure commit starts from that cancellation.
An already-started completion transaction may finish atomically.
The lease expires naturally and a new worker may recover the job. Late results
from a judge that ignored AbortSignal must be fenced out. Sandbox adapters must
honor cancellation by destroying the entire container; the Docker driver now
implements verified removal and has real cancellation tests.
Idle polling and retry waits are abortable, without a busy loop.

## Required checks

Unit tests use fake store/judge: valid/malformed output, idle behavior, exceptions,
timeout, heartbeat loss, cancellation and terminal/persistence error handling.
Real PostgreSQL tests cover concurrent claims, locked-row skipping, lease renewal,
expired/stale completion, rollback, retry exhaustion and one effective result.
A separately spawned fake-judge worker is killed while holding a claim; a fresh
process recovers that claim and persists exactly one result. No live model calls.

## Standalone process

Run `npm run judge:build`, then `npm run worker:dev` in a separate terminal with
the same root database configuration as the API. Compiled entry point:
`npm run build` followed by `npm run worker`. Pass `-- --once` to process at most
one eligible job. `JUDGE_IMAGE` defaults to the local `leetkob-judge:cpp17` image.

Startup verifies database tables, reaps expired scoped containers, resolves the
image to an immutable ID and probes the trusted CPU helper inside the canonical
sandbox. Missing image/accounting fails before a job claim. SIGINT/SIGTERM abort
the worker and drain active Docker operations before closing the database pool.

Container scope is SHA-256 of database host, port and path, excluding credentials.
Each container carries its scope, fresh owner nonce and a 120-second expiry.
Startup and a five-second background sweep remove only expired, validated owned
containers in that scope. See [sandbox cleanup](sandbox.md). Reaper errors stop
the worker; unknown/foreign containers are never deleted.

`npm run test:worker-docker` uses actual HTTP intake, disposable PostgreSQL, the
standalone CLI and Docker. It proves queued-before-start processing, one result
after restart, recovery after kill, graceful active shutdown and startup failure
before claiming. Recovery explicitly expires the test job lease and advances the
test-scope reaper clock; it does not wait for the natural two-minute expiry.
Completed student reads add only the validated test-verdict projection described
in [the submission contract](submissions.md); private constraint reports stay internal.
