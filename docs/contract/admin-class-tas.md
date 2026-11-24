# Admin class TA assignment — version 1

Implements FAQ-01's admin assignment of TAs to existing classes. These endpoints
require a Bearer-authenticated admin with a database identity. The repository
rechecks the actor's current admin role; session classIds grant no access.
They never create accounts, change roles/passwords or expose student submissions.

## Endpoints

- GET /admin/classes: returns {items, nextCursor}. Each class contains exactly
  {classId, name, taCount}; includes all classes, ordered by classId using C
  collation. Optional exclusive `after` class-ID cursor, 50 items/page.
- GET /admin/classes/{classId}/tas: returns {items, nextCursor}. Each TA contains
  exactly {userId, email, assignedAt}, ordered by normalized email using C
  collation. Optional exclusive `after` email cursor, 50 items/page. Only current
  TA accounts assigned to this class are included.
- GET /admin/classes/{classId}: returns exactly {classId, name, taCount}. No
  query parameters; the same admin/current-class checks apply.
- POST /admin/classes/{classId}/tas: body exactly {email}, an existing TA's
  normalized email. New assignment returns 201, {classId, ta, added:true}.
  Duplicate assignment returns 200, added:false and the original assignedAt.
  Missing accounts and accounts with another role share a 404 response.

POST is transactional and idempotent under concurrency. Lock class, current
admin role and target TA role through commit; insert one membership or return
the existing one. Failure rolls back. Existing membership tables suffice; no
migration or alteration of the TA/student catalog contract is required.

## Validation and errors

Strict case-sensitive paths, no trailing slash. /admin/classes allows GET only;
the /tas endpoint allows GET, POST only (HEAD rejected). Unsupported methods
return 405 with Allow. Then authenticate and require admin, validate path/query,
check persistence and current database authorization before parsing POST JSON.
GET reads authorization and data in a read-only repeatable-read transaction.

Class IDs use the existing class- identifier rules. No unknown/duplicate query
parameters, empty query or POST query. Emails trim/lowercase, at most 254
characters, with no control/surrogate characters. JSON must be uncompressed UTF-8
application/json, at most 8192 bytes. Unknown fields (including role and actorId)
are rejected. Never return password hashes, session values or raw database errors.

401 missing/invalid credential; 403 wrong or revoked role/missing actor ID;
404 missing class/TA account; 400 invalid path/query/body; 413 oversized body;
415 media/encoding error; 503 persistence unavailable; sanitized 500 otherwise.
All responses are no-store, errors use the existing Problem Details format.

## Admin interface

/admin/classes lists classes and links to /admin/classes/{classId}. Detail shows
the class name, paginated assigned TAs and an email assignment form. Admin-only
navigation; direct visits by other roles show no private data and make no admin
requests. Loading, empty, error/retry and added/already-assigned feedback are
required. No automatic POST retries. Refresh the roster and count after success.
Navigation/logout aborts in-flight requests and ignores late results. A 401
clears the session; revoked permissions clear data and hide the assignment form.

## Verification

HTTP tests cover role denial, forged role fields, strict validation, public
projections, cursor forwarding, duplicate behavior and authorization before JSON
parsing. Real PostgreSQL tests cover fresh role checks, persistence, cross-class
assignment, concurrent duplicates, rollback and pagination. No live model calls.
