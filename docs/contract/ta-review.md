# Persistent TA review — PA3 additive contract

The PA2 GET `/labs/{labId}/review-queue` keeps its path, auth/error ordering,
pagination, four required item fields and oldest-first ordering. Production now
uses PostgreSQL. Real items additionally include constraintId, constraintText,
deduction, verdict, evidence, reason, explanation, origin and sampledPass. Full
source and model call logs are excluded from the list. Demo fixtures retain the
original shape. No student/API publication behavior changes.

Only the latest received submission for each student/lab counts, ordered by
submitted_at then submission_no. A newer queued or non-AC submission suppresses
older AC reviews (FAQ-02/04). Constraint proposals are derived from existing
validated stored reports; absent reports become system unsure/report-unavailable,
not a guessed pass. Current statement/constraint text must match report snapshots;
stale snapshots become unsure requiring rechecking/manual review. Deductions are
read from the TA's current constraint and never chosen by the model.

Every violation and unsure enters the queue. Exactly ceil(P/10) of the lab's P
active proposed pass pairs is sampled (FAQ-10), using a database-generated random
seed stored per judge result and a stable rank per constraint. GET never redraws
or writes a sample. The sample may change when the counted submission population
changes. Sampling uses proposal verdicts, including already reviewed pass pairs;
completing one review does not continually pull in replacement samples.

GET `/labs/{labId}/reviews/{reviewId}` returns the current counted pair, even if
unsampled or completed. It adds original source, revision (opaque 32 hex), version
(initial 1), status (pending/completed), decision (nullable), and audit history.
No student email, private tests, credentials or raw provider response/call log is
returned. TA can review every counted pair, not only selected queue pairs.

GET `/labs/{labId}/reviews` lists all counted pairs (including unsampled passes and
completed decisions), with the same page/pageSize bounds, ordering and metadata.
Its item status is pending/completed. This separate path preserves PA2 queue
semantics while allowing the TA to discover and open any counted pair (FAQ-10).

POST `/labs/{labId}/reviews/{reviewId}/decisions` accepts exactly:

```json
{
  "verdict": "violation",
  "evidence": [{ "line": 4, "text": "  std::sort(a, a + n);" }],
  "reason": "Confirmed the banned call.",
  "expectedVersion": 1,
  "expectedRevision": "0123456789abcdef0123456789abcdef"
}
```

Verdict is pass or violation, never unsure. Reason is trimmed, 1–1000 code points.
Evidence has at most 20 unique ascending physical lines and exact original text;
violation requires at least one nonblank line. Pass requires empty evidence.
The body is UTF-8 JSON, at most 131072 bytes; reject unknown fields/null/wrong types.
No query parameters. Revision fences proposal/statement/constraint changes;
version fences concurrent decisions. Stale values return 409, no writes. Invalid
evidence returns 400. A non-counted or absent pair returns 404. Each success returns
200 detail with version incremented, status completed and an appended audit event
containing actor, server time, previous verdict and new decision. No default
selection is supplied by the UI. Decision history is never overwritten.

All paths authenticate and require TA role before input validation. Database reads
and writes recheck current role and class membership; admins/students receive 403,
another-class TA receives 403 for an existing lab, missing lab 404. Authorize before
reading decision bodies. Unsupported methods give 405 with the exact Allow header.
Unexpected errors are sanitized 500; decision, version and audit write atomically.
Lists/details are read-only, no mark/grade is computed or published.

Old proposal/decision history remains stored when a student resubmits. A decision
against an obsolete pair cannot affect the counted submission. Concurrent intake
can change the population immediately after a read; clients refresh on 404/409.
At write time the latest committed counted pair and current revision are checked.

Source: class brief section 3 and FAQ-02/04/08/09/10/11. Publish/appeals remain
separate work. Unit HTTP tests use synthetic injected stores; PostgreSQL tests
prove actual filtering, stable sampling, isolation and transactional decisions.
