# Submissions module

Implements POST `/labs/:labId/submissions` and student-only GET
`/submissions/:submissionId`. See [the contract](../../../../../docs/contract/submissions.md).
Routes/validation/controllers/services use an injectable store; production uses
the PostgreSQL repository. Original UTF-8 C++17 source (at most 64 KiB) and one
unique job are inserted in the same transaction. Recheck database role, class
membership and the opening/deadline window while holding shared row locks.

Receipts contain only IDs, language, processing status and server receipt time.
No private tests, constraint/model evidence or grades are returned. Own receipt
reads require current class membership. Subsequent attempts remain separate;
counted selection is by received time, then identity sequence, never judge order.

The durable queue now exists; the separate worker, sandbox judge and result
storage are still pending. Request handlers do not compile/run code or call a
model. Do not interpret a queued receipt as proof of sandbox/worker completion.
