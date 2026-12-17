# Read and decide published deduction appeals (PA5)

The existing [student POST](submission-appeals.md) creates an appeal for a
published deduction. TA decisions and student history use the endpoints below.
All require Bearer auth. Paths are case-sensitive with no trailing slash.

## Read appeals

- `GET /labs/{labId}/appeals` lists appeals for a TA's assigned lab. Return
  `{ items, nextCursor }` in ascending appeal UUID order, up to 50 items. Pass
  `?after=<uuid>` to fetch the next page. `nextCursor` is null on the last page.
  Each TA list item also contains `reviewId` for the original constraint review,
  or null if no matching review is stored.
- `GET /submissions/{submissionId}/appeals/history` returns `{ items }` for a
  student who owns the submission and still belongs to its class. History remains
  available after the seven-day intake window and after a deduction is removed.
  An owned submission without appeals returns an empty list.

Both return 200 and `Cache-Control: no-store`. Each item contains `appealId`,
`submissionId`, `constraintId`, `explanation`, `status`, `createdAt` and
`decision`. The status is `pending`, `accepted` or `rejected`. The decision
is null while pending. After a decision it contains `reason`, `decidedBy`
(the TA's UUID), `decidedAt` (UTC ISO 8601), `previousScore` and `finalScore`
(points). Rows without decision metadata from before this feature still return
their stored status with a null decision.

## POST /labs/{labId}/appeals/{appealId}/decision

Use uncompressed UTF-8 JSON, at most 16,384 bytes, with these two fields.

```json
{
  "decision": "accepted",
  "reason": "The recursive call satisfies the constraint."
}
```

The decision is `accepted` or `rejected`. Trim the reason and require 1–1000
Unicode code points with no NUL or unpaired surrogate. The server supplies the
TA identity and time. Return 200 with the decided item and `Cache-Control: no-store`.

Recheck the TA's class membership and role in the transaction. Only pending
appeals can be decided. On acceptance, remove the matching deduction from the
published grade and recompute the score using the remaining deductions. On
rejection, keep the grade as it was. Both decisions retain the reason, actor,
time and the before/after scores in a decision record. The published grade,
decision record and appeal status change together. Two simultaneous decisions
on the same appeal can succeed at most once. A finalized appeal cannot be reopened.
The student's seven-day intake window does not limit the TA's decision.

## Errors

| HTTP | Problem suffix         | When                                                                                         |
| ---- | ---------------------- | -------------------------------------------------------------------------------------------- |
| 400  | invalid-request        | Invalid identifier, query or body                                                            |
| 401  | unauthenticated        | Missing or invalid Bearer credential                                                         |
| 403  | forbidden              | Wrong role or no longer assigned to the class                                                |
| 404  | not-found              | Missing lab, appeal outside the requested lab, or submission outside the student's ownership |
| 405  | method-not-allowed     | Wrong HTTP method                                                                            |
| 409  | conflict               | Appeal is already final or its published deduction is no longer active                       |
| 413  | payload-too-large      | JSON exceeds the transport limit                                                             |
| 415  | unsupported-media-type | Unsupported encoding or content type                                                         |
| 503  | service-unavailable    | Appeal storage is unavailable                                                                |

Method and auth checks precede validation. All errors use Problem Details and
avoid including source, test data, authentication credentials or database errors.

Sources are [FAQ-12](../../specs/FAQ.md#faq-12), [FAQ-13](../../specs/FAQ.md#faq-13)
and [FAQ-14](../../specs/FAQ.md#faq-14).
