# Create lab API contract — version 1 (PA3)

Status: implemented under `apps/backend/src/modules/labs/`. HTTP contract tests
are in `apps/backend/tests/create-lab.contract.test.mjs`; PostgreSQL integration
tests exercise the actual endpoint. Production login/session issuance remains
pending; the endpoint requires an injected server-resolved database user identity.

## 1. Conventions

- Endpoint: `POST /classes/{classId}/labs`. Paths are case-sensitive and have no
  trailing slash. No query parameters are accepted.
- Requests use `Content-Type: application/json`, optionally with `charset=utf-8`.
  Success responses are UTF-8 JSON. Every response carries
  `Cache-Control: no-store`.
- Authenticate with `Authorization: Bearer <opaque-token>`. The scheme is
  case-insensitive. Resolve the user, role and current class assignments on the
  server; never trust permissions supplied in the body or query.
- Class IDs match `^class-[a-z0-9][a-z0-9-]{0,59}$` after one percent-decoding
  pass. Generated lab IDs follow the existing review queue contract:
  `^lab-[a-z0-9][a-z0-9-]{0,59}$`.
- Timestamps are valid UTC calendar dates in `YYYY-MM-DDTHH:mm:ss.sssZ` format.
  All comparisons use server time. IDs and timestamps are generated server-side
  unless explicitly listed as request fields below.
- Reject unknown object fields, wrong JSON types and explicit `null` values.
  Optional fields use defaults only when omitted. Clients ignore additional
  response fields.
- String lengths below count Unicode code points; byte limits count UTF-8 bytes.
  Never trim or otherwise rewrite test input or expected output.

## 2. Errors

Errors follow the existing Problem Details conventions in
[the review queue contract](review-queue.md#2-errors). Required fields are `type`,
`title`, `status`, `detail` and `instance`. `instance` is the requested path without
its query string. Internal errors use `/` and the exact detail
`An unexpected error occurred.` No error includes test contents, credentials,
database messages or stack traces.

| HTTP | Type suffix after `urn:leetkob:problem:` | Title                   | When                                                                                        |
| ---- | ---------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------- |
| 400  | `invalid-request`                        | Invalid request         | Invalid ID/query/body, malformed JSON, or a validation rule below fails                     |
| 401  | `unauthenticated`                        | Authentication required | Missing, malformed, expired or unrecognized credentials; include `WWW-Authenticate: Bearer` |
| 403  | `forbidden`                              | Access denied           | Caller is not a TA, or is not assigned to the existing class                                |
| 404  | `not-found`                              | Resource not found      | Class does not exist, or path does not match a route                                        |
| 405  | `method-not-allowed`                     | Method not allowed      | Method is not POST on this path; include `Allow: POST`                                      |
| 413  | `payload-too-large`                      | Payload too large       | Request body exceeds 4,194,304 bytes                                                        |
| 415  | `unsupported-media-type`                 | Unsupported media type  | Missing/unsupported Content-Type, non-UTF-8 charset, or non-identity Content-Encoding       |
| 500  | `internal-error`                         | Internal server error   | Unexpected failure; the transaction must not leave partial lab data                         |

Example for a TA assigned to another class:

```http
HTTP/1.1 403 Forbidden
Content-Type: application/problem+json; charset=utf-8
Cache-Control: no-store

{
  "type": "urn:leetkob:problem:forbidden",
  "title": "Access denied",
  "status": 403,
  "detail": "Only an assigned TA may create a lab in this class.",
  "instance": "/classes/class-02/labs"
}
```

## 3. Resources

### CreateLabRequest

The JSON root must be an object. All fields are required except `limits`.

| Field         | Type and rule                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `title`       | String, 1–200 code points after trimming; store the trimmed value                                                            |
| `statement`   | String containing the problem statement, 1–65,536 code points; must contain non-whitespace text; preserve the original value |
| `opensAt`     | UTC timestamp; may be in the past to open immediately                                                                        |
| `deadline`    | UTC timestamp strictly after `opensAt` and after the server validation time                                                  |
| `constraints` | Array of 1–50 ConstraintInput objects; preserve array order                                                                  |
| `tests`       | Array of 1–100 TestInput objects; preserve array order                                                                       |
| `limits`      | Optional LimitsInput object                                                                                                  |

`classId` comes exclusively from the path. Fields such as `labId`, `createdBy`,
`publishedAt`, `role`, `classIds`, verdicts and grades are not accepted.

### ConstraintInput

| Field       | Type and rule                                                       |
| ----------- | ------------------------------------------------------------------- |
| `text`      | String, 1–2,000 code points after trimming; store the trimmed value |
| `deduction` | Finite JSON number from 0 to 10 inclusive, in multiples of 0.01     |

Generate lab-local constraint IDs `C1`, `C2`, etc. in request order. These IDs
remain stable if constraints are edited later; never renumber existing IDs.
Deduction arithmetic uses integer hundredths of a mark to avoid floating-point
rounding errors. Total deductions may exceed 10; the eventual grade has a floor
of zero. A deduction is selected by the TA, never by the model.

No client-provided checker type or executable checker configuration is accepted.
The checker interprets constraint text using the published eval conventions;
ban-list constraints start with `Do not use` or `Do not call` and put banned names
in backticks. Other constraints may require semantic review. Do not restrict
constraints to particular dev-set problem IDs or algorithms.

### TestInput

| Field            | Type and rule                   |
| ---------------- | ------------------------------- |
| `input`          | String, 0–1,048,576 UTF-8 bytes |
| `expectedOutput` | String, 0–1,048,576 UTF-8 bytes |

The combined UTF-8 size of all `input` and `expectedOutput` strings must be at
most 2,097,152 bytes. The separate 4 MiB HTTP body limit still applies to the
encoded JSON, including escaping. Empty input/output is valid. Assign test IDs
and 1-based positions server-side. Tests are inert data: this endpoint neither
executes them nor invokes a compiler or model.

### LimitsInput

| Field            | Type and rule                              | Default |
| ---------------- | ------------------------------------------ | ------- |
| `cpuTimeSeconds` | Integer from 1 to 5 inclusive, per test    | 1       |
| `memoryLimitMb`  | Integer from 64 to 512 inclusive, per test | 256     |

If `limits` is omitted or `{}`, apply both defaults. Derive wall time as three
times CPU time. Other runner settings are fixed: `g++ -std=c++17 -O2`, a 10-second
compile timeout, 64 KiB source limit, 16 processes including threads, and 1 MiB
output per test. Memory limits include swap. TA input cannot relax sandbox
isolation, set commands, pass environment variables or mount host paths.

### CreatedLab

| Field                                       | Type and rule                                                     |
| ------------------------------------------- | ----------------------------------------------------------------- |
| `labId`                                     | Generated lab ID                                                  |
| `classId`                                   | Requested class ID                                                |
| `title`, `statement`, `opensAt`, `deadline` | Validated stored request values                                   |
| `constraints`                               | Ordered array of objects with `constraintId`, `text`, `deduction` |
| `testCount`                                 | Number of persisted tests                                         |
| `limits`                                    | Object with effective `cpuTimeSeconds` and `memoryLimitMb`        |
| `createdAt`                                 | Server-generated UTC timestamp                                    |

All fields are required. The response excludes test input/output, authentication
data and model output. No submission, review verdict or grade is created.

## 4. Endpoint behavior

### POST /classes/{classId}/labs

Check in this order and stop at the first failure:

1. Match path and method: 404 or 405 as above. OPTIONS is outside this contract.
2. Authenticate and require the TA role: 401 or 403. Admin accounts do not inherit
   TA permissions through this endpoint.
3. Decode and validate `classId` and reject all query parameters: 400.
4. Load the class, then verify current TA assignment: 404 or 403. As in PA2, an
   authenticated TA can distinguish a missing class from an existing unassigned
   class. Do not return the class contents on failure.
5. Check media type/encoding, enforce the body byte limit while reading, parse
   JSON and validate all resource rules: 415, 413 or 400. Do not buffer or parse
   this body in a global middleware before authentication and ownership checks.
6. In one database transaction, recheck class existence and TA assignment, then
   persist the lab, constraints and tests. A revoked assignment gives 403; a
   deleted class gives 404. No related rows survive a failed transaction.
7. Respond with **201 Created** and the CreatedLab JSON only after commit.

The lab can accept submissions when `opensAt <= server receipt time < deadline`.
There is no separate opening or publishing action in this creation contract.
Grades remain unpublished. Future constraint edits must follow FAQ-07; creation
does not authorize adding constraints to a lab that already exists.

### Repeated requests and durability

POST is not idempotent. Each successful request creates a new lab, even if the
title and body repeat. Titles need not be unique within a class. No idempotency
header is defined in version 1; clients must not blindly retry after an ambiguous
connection failure. Persist data in the database, not process-local arrays.
Restarting the API must retain all committed rows.

### Example

The dates below illustrate the schema; use a future deadline when testing.

```http
POST /classes/class-01/labs HTTP/1.1
Authorization: Bearer <ta-token>
Content-Type: application/json

{
  "title": "Sorting lab",
  "statement": "Read n integers and print them in ascending order.",
  "opensAt": "2026-11-22T01:00:00.000Z",
  "deadline": "2026-11-25T14:00:00.000Z",
  "constraints": [
    { "text": "Do not call `std::sort`.", "deduction": 3 },
    { "text": "Implement merge sort.", "deduction": 4 }
  ],
  "tests": [
    { "input": "3\n3 1 2\n", "expectedOutput": "1 2 3\n" }
  ]
}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8
Cache-Control: no-store

{
  "labId": "lab-example-01",
  "classId": "class-01",
  "title": "Sorting lab",
  "statement": "Read n integers and print them in ascending order.",
  "opensAt": "2026-11-22T01:00:00.000Z",
  "deadline": "2026-11-25T14:00:00.000Z",
  "constraints": [
    { "constraintId": "C1", "text": "Do not call `std::sort`.", "deduction": 3 },
    { "constraintId": "C2", "text": "Implement merge sort.", "deduction": 4 }
  ],
  "testCount": 1,
  "limits": { "cpuTimeSeconds": 1, "memoryLimitMb": 256 },
  "createdAt": "2026-11-21T10:00:00.000Z"
}
```

## 5. Sources, decisions and verification

Product rules come from the LeeTKOB brief sections 3–5 and the product-owner FAQ:

- FAQ-01: TA creates labs only in assigned classes; admin creates classes and
  assigns TAs.
- FAQ-03: submission deadlines use server receipt time.
- FAQ-05: compiler and execution limits.
- FAQ-06: students see constraint text and deductions and receive the review
  notice when submitting.
- FAQ-07: constraints have restricted edits after opening.
- FAQ-08 and FAQ-12: constraint verdicts stay private before publication; creating
  a lab never publishes marks.

The course documents are supplied locally as `specs/Spec.pdf`, `specs/PA#3.pdf`
and `specs/FAQ.md`. The local `specs/` folder may be ignored by Git. These source
identifiers are not claims that the files are committed.

Team decisions in this contract are the endpoint/schema, naming, request size and
array/string caps, two-decimal deductions, integer CPU/memory settings, creation
with an opening schedule, error ordering, transaction behavior and retry policy.
They are not additional requirements attributed to the lecturer.

Verification scope:

- Valid creation, defaults, custom limits, response shape and persisted contents.
- Missing/invalid credentials, student/admin rejection, missing class and TA in
  another class; verify invalid bodies do not override authorization failures.
- Invalid IDs, query parameters, JSON types, nulls, unknown fields, media types,
  body sizes and validation boundaries, including invalid calendar timestamps.
- Empty test strings and exact preservation of whitespace/newlines.
- Database rollback on a constraint/test insert failure; no partial lab survives.
- Assignment revocation before commit, repeated POSTs and durable data after an
  API restart. Use a fake clock for time-dependent cases.
- No test contents in responses, no model calls, no judge jobs and no grades.

### Current test coverage

Run the initial HTTP suite with:

```sh
node --import tsx --test apps/backend/tests/create-lab.contract.test.mjs
```

It also runs in the normal `npm run test` command and existing CI test job. It
checks HTTP success/error behavior, authorization, validation, request boundaries,
response privacy, repeated creation and error precedence. The fixture uses the
implemented `labStore` and `now` injection points, with synthetic user IDs and an
in-memory test store. The original HTTP assertions are unchanged. An unrecognized
synthetic token tests credential rejection; expiry enforcement by a real
authenticator still needs its own tests. Malformed UTF-8 is additionally rejected
instead of being silently replaced inside otherwise valid JSON.

Real PostgreSQL tests are in
`apps/backend/integration/database.integration.mjs` (see [database setup](../database.md)):
they verify migration transactions, repository authorization/locking, exact
stored text/order and rollback. HTTP integration cases also verify committed
creation, rejection without writes, sanitized database insert failures, and
membership revocation/class deletion between preflight and transactional writes.
Recreating the API and pool against the same test database retains the earlier
lab. There is no model/compiler/queue/grade operation in this endpoint. An
in-memory fixture alone is not evidence of database persistence or atomicity.

Preserve the existing PA2 review queue contract and tests. Changes to this
contract must be recorded with their tests; incompatible changes after
implementation require a version and migration plan.
