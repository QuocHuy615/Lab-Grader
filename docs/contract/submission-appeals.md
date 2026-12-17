# Submit an appeal for a published deduction (PA5)

This contract covers student intake. See [appeal decisions and history](appeal-decisions.md)
for TA decisions and the read endpoints.

## POST /submissions/{submissionId}/appeals

An authenticated student can appeal one published deduction on their own counted
submission. Use `Authorization: Bearer <token>` and uncompressed UTF-8
`Content-Type: application/json`. The path is case-sensitive, with no trailing
slash or query string. `submissionId` matches `^sub-[a-f0-9]{32}$`.

```json
{
  "constraintId": "C2",
  "explanation": "The recursive call on line 12 implements the required algorithm."
}
```

These are the only two fields. `constraintId` matches `^C[1-9][0-9]*$`.
Trim `explanation` and require 1–1000 Unicode code points with no NUL or
unpaired surrogate. The JSON transport limit is 16,384 bytes.

## Eligibility and storage

- Recheck the student's current database role, submission ownership and class
  membership before writing. Treat a submission owned by a different student as
  missing, even if both students are in the same class.
- The lab must be published. The submission ID must match the published grade's
  counted submission, and `constraintId` must identify a deduction on that grade.
  Test verdicts and manually assigned marks are outside this endpoint.
- The server records `receivedAt` after validating the body. Accept appeals from
  the time of publication up to, but not including, `publishedAt + 7 days`
  (`7 × 24 hours`). The student's clock does not affect eligibility.
- Persist one appeal per `(submission_id, constraint_id)`. A duplicate request
  returns `409` for every existing appeal status, including after an accepted
  appeal removes the deduction. Check for the prior appeal before checking that
  the deduction is still active. Use a database uniqueness constraint so racing
  requests can create at most one row.
- Submit creates a `pending` appeal and leaves the published grade unchanged.
  The seven-day deadline governs submissions by students. TA decisions and appeal
  history have their own endpoints.

Return **201 Created** with `Cache-Control: no-store` after the insert commits.
The response has exactly these fields. `appealId` is a UUID, and `createdAt` is
the server's creation timestamp in UTC ISO 8601.

```json
{
  "appealId": "2691a172-8f95-4bce-af9b-1c75c7ac9636",
  "submissionId": "sub-0123456789abcdef0123456789abcdef",
  "constraintId": "C2",
  "explanation": "The recursive call on line 12 implements the required algorithm.",
  "status": "pending",
  "createdAt": "2026-12-24T05:00:00.000Z"
}
```

## Errors

Use the repository's Problem Details format with `Cache-Control: no-store`.
Precedence is method, authentication and student role, path and body validation,
then transactional eligibility. Check ownership before interpreting the grade or
deduction. A failed request leaves appeals and grades unchanged. Error responses
omit submission code, review proposals and private database details.

| HTTP | Problem type suffix    | Meaning                                                                                                           |
| ---: | ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
|  400 | invalid-request        | Invalid path, query, JSON or fields                                                                               |
|  401 | unauthenticated        | Missing or invalid bearer. Send `WWW-Authenticate: Bearer`                                                        |
|  403 | forbidden              | Not a current student or no longer enrolled in the class                                                          |
|  404 | not-found              | Submission is missing or belongs to someone else, or the owned submission/deduction is not on the published grade |
|  405 | method-not-allowed     | Method is not `POST`. Send `Allow: POST`                                                                          |
|  409 | conflict               | Lab is unpublished, the appeal window ended or an appeal exists                                                   |
|  413 | payload-too-large      | JSON transport limit exceeded                                                                                     |
|  415 | unsupported-media-type | Unsupported content type, charset or encoding                                                                     |
|  500 | internal-error         | Unexpected failure                                                                                                |
|  503 | service-unavailable    | Appeal storage is unavailable                                                                                     |

Sources are [FAQ-01](../../specs/FAQ.md#faq-01),
[FAQ-08](../../specs/FAQ.md#faq-08), [FAQ-12](../../specs/FAQ.md#faq-12),
[FAQ-13](../../specs/FAQ.md#faq-13) and [FAQ-14](../../specs/FAQ.md#faq-14).
