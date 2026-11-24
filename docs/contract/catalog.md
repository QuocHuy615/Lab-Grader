# Class and lab browsing — version 1 (PA3)

Implements FAQ-01 and FAQ-06. These authenticated read endpoints serve students
and TAs; admin management is a separate feature. Only current database class
membership grants access. Session-supplied class IDs are never authorization.

- GET `/classes`: own classes, ordered by class ID.
- GET `/classes/{classId}`: one own class.
- GET `/labs`: labs in own classes, ordered by lab ID. Optional `classId`
  restricts the list to one accessible class; `mine=1` restricts a TA's list to
  labs they created. Students cannot use `mine`.
- GET `/labs/{labId}`: lab summary, statement and declared constraints.

Lists return `{items, nextCursor}` with at most 50 items. `after` accepts the
last class/lab ID from `nextCursor`; it is exclusive. `nextCursor` is null when
no more rows remain. Each page independently checks current permissions.
IDs match `class-` or `lab-` followed by 1–60 lowercase letters, digits or
hyphens, starting with a letter/digit. Duplicate or unknown query parameters,
invalid IDs, empty queries and invalid `mine` values return 400. Paths are
case-sensitive and have no trailing slash. Only GET is supported (HEAD is 405).

Class fields: `classId`, `name`, `studentCount`, `taCount`, `labCount`.
Lab summary fields: `labId`, `classId`, `className`, `title`, `opensAt`,
`deadline`, `availability` (upcoming/open/closed), `createdByMe` (TA only true).
Lab detail adds `statement`, `constraints` (`constraintId`, `text`, `deduction`),
`testCount`, `limits` (`cpuTimeSeconds`, `memoryLimitMb`). Counts are numbers.
Only opened labs are visible to students, including closed labs. Opening is
inclusive and deadline exclusive, using server time. TA sees future labs too.
Student class lab counts use the same visibility rule. Membership, actor role
and returned data are read from one consistent database snapshot.

401: missing/invalid bearer. 403: unsupported role, no database actor ID or a
changed database role. 404: missing or inaccessible class/lab, including future
student labs and inaccessible class filters (no existence disclosure). 503:
database-backed store unavailable. Unexpected errors produce a sanitized 500.
All responses use `Cache-Control: no-store`; errors use the project's problem
JSON shape. Method validation precedes auth; auth precedes input validation.

Only listed fields are returned. Private tests (input and expected output),
student roster/identity, submission source, AI reports and grades are excluded.
Statement and constraints are untrusted text, never executed/rendered as HTML.

UI: classes → class details and labs → lab details → student submission link
carrying `labId`. TA has a separate create-lab screen, links to created lab
details and the review queue. Lists support loading further pages, loading,
empty, error/retry and authentication states. Requests are cancelled and stale
results discarded on navigation/session changes. No live model calls occur.
