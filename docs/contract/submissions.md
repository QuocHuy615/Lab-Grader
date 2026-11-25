# Student submissions API — version 1 (PA3)

Status: implemented with HTTP contract and PostgreSQL integration tests.
Worker/sandbox execution runs separately; these endpoints never compile, run
code or call a model. GET now exposes safe completed test verdicts (FAQ-02),
while intake and nonterminal receipt fields remain unchanged.

## Policy and boundaries

Follow [FAQ-02](../../specs/FAQ.md#faq-02), [FAQ-03](../../specs/FAQ.md#faq-03),
[FAQ-05](../../specs/FAQ.md#faq-05) and [FAQ-08](../../specs/FAQ.md#faq-08).
Students may resubmit without a per-lab attempt limit. Every successful POST is a
new attempt; clients must not automatically retry POST after a network failure.
The counted attempt is the last valid submission before the deadline, ordered by
`submitted_at DESC, submission_no DESC` for deterministic equal-time ties. Judge
completion order must never determine the counted attempt.

Only an authenticated student with a database user ID and current membership of
the lab's class may submit. The transaction rechecks the current database role,
membership and lab window, holding shared locks until commit. Opening is inclusive;
deadline is exclusive: `opensAt <= receivedAt < deadline`. `receivedAt` is captured
on the server after the complete bounded JSON body is parsed and validated, before
waiting for database locks. Slow uploads completed after the deadline are rejected;
database/queue delays after receipt do not make an on-time submission late.

Students are told at submission that Accepted code will be checked by hard rules
and a model, with comments/identity removed before model use, and TA review before
deductions are published. Intake stores the original source unchanged. Stripping
and judging are not performed by the request handler.

## POST /labs/{labId}/submissions

Case-sensitive, no trailing slash or query string. IDs match
`^lab-[a-z0-9][a-z0-9-]{0,59}$` after one URL decoding pass.
Use `Authorization: Bearer <opaque-token>` and uncompressed UTF-8
`Content-Type: application/json` (optional UTF-8 charset).

```json
{ "language": "cpp17", "source": "int main() { return 0; }\n" }
```

Exactly these two fields are required. Reject unknown fields, null, arrays,
other languages, empty/whitespace-only source, NUL and unpaired UTF-16 surrogates.
Source is at most 65,536 UTF-8 bytes, preserved exactly (including CRLF and comments).
The JSON transport limit is 524,288 bytes to allow escaped source characters.
Invalid/oversize source creates neither a submission nor a job.

On success return **202 Accepted** only after both inserts commit, with
`Location: /submissions/{submissionId}` and `Cache-Control: no-store`:

```json
{
  "submissionId": "sub-0123456789abcdef0123456789abcdef",
  "labId": "lab-example",
  "language": "cpp17",
  "status": "queued",
  "submittedAt": "2026-11-23T10:00:00.000Z"
}
```

A persistent `judge_jobs` row has a unique submission reference. No in-memory
timer, HTTP callback or direct judge call substitutes for the queue. Pending rows
survive API/pool recreation and remain queued while no worker is running. There
is no claim here that this intake alone proves worker recovery or exactly one set
of judge verdicts; those require the future worker/sandbox tests.

## GET /submissions

Student submission history endpoint (FAQ-01, FAQ-02, FAQ-03, FAQ-08). Case-sensitive,
no trailing slash. Only GET is supported (`405` with `Allow: GET` otherwise, including
HEAD). Requires an authenticated student (`401` if missing/invalid/expired bearer,
`403` if role is not `student` or database role changed).

Optional query parameters:

- `labId`: matches `^lab-[a-z0-9][a-z0-9-]{0,59}$`. Restricts results to one lab.
  If the lab does not exist, has not opened yet (`opensAt > now`), or the student
  is not currently a member of its class, return `404` (no existence disclosure).
- `after`: exclusive cursor from `nextCursor`, matching `^sub-[a-f0-9]{32}$`.

Empty `?`, duplicate query keys, unknown parameters, or invalid `labId`/`after`
values return `400`.

Returns **200** with `Cache-Control: no-store` and `{ items, nextCursor }`, returning
at most 20 items per page, ordered deterministically by
`submitted_at DESC, submission_no DESC` across submissions belonging to the
authenticated student in opened labs (`opensAt <= now`) of classes where the student
is currently a member:

```json
{
  "items": [
    {
      "submissionId": "sub-0123456789abcdef0123456789abcdef",
      "labId": "lab-example",
      "labTitle": "Sorting Lab",
      "classId": "class-a",
      "className": "Class A",
      "labDeadline": "2026-11-23T12:00:00.000Z",
      "labAvailability": "open",
      "language": "cpp17",
      "status": "completed",
      "submittedAt": "2026-11-23T10:00:00.000Z",
      "verdict": "AC",
      "isCounted": true,
      "countedState": "provisional"
    }
  ],
  "nextCursor": null
}
```

- `verdict` is included only when `status === "completed"` and validated from stored
  judge results (`AC`, `WA`, `TLE`, `MLE`, `RE`, `CE`); omitted for `queued`,
  `running`, or `failed`.
- `isCounted` is `true` only for the single valid submission (`opensAt <= submittedAt < deadline`)
  with the latest `(submitted_at, submission_no)` for that `(labId, studentId)`,
  regardless of verdict or judge completion order.
- `countedState` is `"provisional"` when `isCounted && now < labDeadline`,
  `"final"` when `isCounted && now >= labDeadline`, and `null` when `!isCounted`.
- No source code, test input/output, logs, job IDs, constraint verdicts, evidence,
  `unsure` states, sampling flags, TA decisions, deductions or marks are returned.

## GET /submissions/{submissionId}

Submission IDs match `^sub-[a-f0-9]{32}$`. No query/trailing slash. Return **200**
with the same five receipt fields, reading status from the durable job. The
allowed lifecycle is `queued`, `running`, `completed`, `failed`.
`completed` is processing state, never an alias for the judge verdict AC.
Only the submitting student, still a member of the class, may read this receipt.
Another student's ID returns 404; a removed member returns 403. TA/admin roles
cannot use this student endpoint. No source, test input/output, logs, job IDs,
constraint verdicts, evidence, model output, deductions or marks are returned.

### Completed result — additive PA3 extension

Only when status is completed, GET adds a required `result` object with exactly
`verdict` and `tests`. Overall verdict is AC, WA, TLE, MLE, RE or CE; each test has
exactly `position` (1-based) and `verdict` (AC/WA/TLE/MLE/RE), in test order.
CE has an empty tests array because compilation failed before tests could run.
Other verdicts have exactly one entry per lab test; the first non-AC test decides
the overall result, or AC if all pass. Completed without a valid stored result
is an internal error, never an inferred AC. Nonterminal and failed receipts omit
result even if stale/inconsistent internal result data exists.

```json
{
  "submissionId": "sub-0123456789abcdef0123456789abcdef",
  "labId": "lab-example",
  "language": "cpp17",
  "status": "completed",
  "submittedAt": "2026-11-23T10:00:00.000Z",
  "result": {
    "verdict": "WA",
    "tests": [
      { "position": 1, "verdict": "AC" },
      { "position": 2, "verdict": "WA" }
    ]
  }
}
```

The database query selects judge verdict/test positions only, not private input,
expected/actual output, diagnostics, raw logs, hard-rule/semantic reports, TA
decisions, deductions or marks. Reconstruct the public shape at the HTTP boundary
as well as validating stored judge data. Access to every own attempt remains
available; viewing does not change which attempt is counted or trigger judging.

The browser polls GET serially every two seconds only while the selected receipt
is queued/running. Stop on completed/failed, logout/unmount, a different selected
submission or a request error. Do not automatically retry POST. A polling error
keeps the last known receipt and offers manual refresh; stop rather than hammering
an unavailable API. Requests are abortable and stale responses cannot replace a
newer selection. Token changes reset receipt state. No new migration is required.

## Errors and precedence

Use existing Problem Details, no-store, `WWW-Authenticate: Bearer` for 401,
and `Allow: POST` or `Allow: GET` for 405. Errors never echo code, credentials,
private tests or database details. Precedence: method, authentication/student role,
path/query validation, resource/class access, body/media validation (POST),
transaction recheck. Nonexistent lab returns 404; a nonmember of an existing lab
gets 403. Missing persistence returns 503; unexpected errors return safe 500.

| HTTP | Type suffix            | Meaning                                                          |
| ---- | ---------------------- | ---------------------------------------------------------------- |
| 400  | invalid-request        | Invalid path/query, JSON, fields, language or source             |
| 401  | unauthenticated        | Missing/invalid/expired bearer                                   |
| 403  | forbidden              | Wrong role, no user ID or no current class membership            |
| 404  | not-found              | Lab/submission missing, or submission belongs to another student |
| 405  | method-not-allowed     | Wrong method                                                     |
| 409  | conflict               | Lab not open yet or deadline reached                             |
| 413  | payload-too-large      | JSON transport limit exceeded                                    |
| 415  | unsupported-media-type | Unsupported media type/charset/content encoding                  |
| 500  | internal-error         | Unexpected failure; transaction rolls back both inserts          |
| 503  | service-unavailable    | Submission storage not configured                                |
