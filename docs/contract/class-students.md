# Class student roster and enrollment — version 1

Implements FAQ-01's TA-adds-students option. Only a current TA assigned to the
class may list or add its students. Admin and student roles cannot use these
endpoints. Membership is in a class, granting access to that class's opened labs;
there is no per-lab enrollment or new-account creation in this feature.

## GET /classes/{classId}/students

Bearer authentication; strict path with no trailing slash. Returns 200 with
`{items, nextCursor}`. Each item contains exactly `{userId, email, joinedAt}`;
joinedAt is the membership creation timestamp. Only current student accounts
are included, ordered by email using C collation. At most 50 items per page.
Optional `after` is the exclusive email cursor from nextCursor. No more rows
means nextCursor is null. Unknown/duplicate query parameters, empty queries or
invalid/non-normalized email cursors give 400. No roster is visible to students.

## POST /classes/{classId}/students

Body: exactly `{ "email": "student@example.test" }`. Email is trimmed and
lowercased, has an email-like shape, at most 254 characters, and no control or
surrogate characters. No query parameters. Uncompressed UTF-8 JSON only; 8192
byte body limit. Existing student accounts only. Missing email and accounts with
another role give the same 404. Never return passwords, hashes or session data.

New membership returns 201 with `{classId, student, added: true}`; an existing
membership returns 200 with `added: false` and the original joinedAt. Concurrent
requests are safe: exactly one new membership, others report already enrolled.
The response is sent only after commit. POST rechecks class, TA role/membership
and target student role in one transaction, locking authorization rows through
commit. Failure rolls back; it never creates users or changes roles/passwords.

## Common behavior and order

Class IDs follow the existing `class-` identifier rules. Unsupported methods
(including HEAD) give 405 with Allow: GET, POST. Then authenticate TA, validate
path/query, check store availability and authorize class before parsing POST JSON.
GET independently checks current permissions and returns a consistent snapshot.
Session classIds and actor/role fields supplied by the caller grant no access.

401 missing/invalid bearer; 403 unsupported role, missing database actor ID,
changed role or TA not assigned; 404 missing class or student account; 400 invalid
inputs; 413 oversized body; 415 unsupported media/encoding; 503 store unavailable.
Unexpected errors use the existing sanitized 500. All responses use no-store;
errors use the project's problem JSON. Authorization precedes student lookup,
so an unrelated TA cannot discover account existence via this endpoint.

UI: TA class details include a paginated roster, empty/loading/error/retry states
and an email form. Explicit submission only; no automatic POST retries. Success
refreshes roster and class count and distinguishes added/already-present states.
Navigation/logout cancels outstanding requests and ignores late responses. No
roster or enrollment form is rendered in the student's class view.
