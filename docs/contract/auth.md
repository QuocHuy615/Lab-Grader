# Authentication API — version 1

The existing API uses Bearer sessions with admin, TA and student roles. The
backend owns password verification and current class access. Login cannot set
role, userId or classIds.

## Conventions and errors

Paths are case-sensitive with no trailing slash or query parameters. Responses
use UTF-8 JSON and `Cache-Control: no-store`. Errors use the existing Problem
Details shape: type, title, status, detail, instance. Internal errors have instance
`/` and exact detail `An unexpected error occurred.`.

Method matching comes first (405 with route-specific Allow), then query rejection
(400), then auth-service availability (503). Login checks media type/encoding
(415), enforces an 8192-byte UTF-8 JSON body limit (413), then validates fields
(400). Only uncompressed application/json with an optional UTF-8 charset is
supported. Invalid UTF-8 is rejected.

| Status | Problem type suffix    | Title                   |
| ------ | ---------------------- | ----------------------- |
| 400    | invalid-request        | Invalid request         |
| 401    | unauthenticated        | Authentication required |
| 405    | method-not-allowed     | Method not allowed      |
| 413    | payload-too-large      | Payload too large       |
| 415    | unsupported-media-type | Unsupported media type  |
| 429    | too-many-requests      | Too many requests       |
| 500    | internal-error         | Internal server error   |
| 503    | service-unavailable    | Service unavailable     |

Each suffix follows `urn:leetkob:problem:`. A 401 includes
`WWW-Authenticate: Bearer`. Passwords, hashes, tokens and database errors must
not appear in error details or application logs.

## POST /auth/login

Request: exactly `{ "email": "<email>", "password": "<password>" }`.
The root must be an object. Email is trimmed/lowercased, must have an email-like
shape and at most 254 UTF-16 code units. Password is preserved exactly, nonempty
and at most 1024 UTF-8 bytes. Unknown fields, nulls and wrong types give 400.

Success: **200** with `{ token, expiresAt, user }`:

- token: a new random 256-bit base64url token (43 characters), returned only to
  this login caller. Each login creates a fresh session.
- expiresAt: server UTC timestamp, one hour after session creation.
- user: `{ userId, email, role, classIds }`; class IDs are sorted. No password
  hash or other users' data is returned.

Wrong password and missing account give the same 401 type/detail. Missing-account
verification uses a random dummy hash. Password hashing uses Node scrypt with
N=32768, r=8, p=3, random 16-byte salt and constant-time comparison. The database
stores only the encoded salt/hash. A password changed during verification cannot
mint a session from its old hash.

Login is limited to 20 valid-shaped attempts per client IP per 60 seconds, before
password work. Excess attempts return 429 with Retry-After: 60. This is a bounded
in-process limiter, not a distributed/global account lock. Express does not trust
arbitrary forwarded IP headers; a reverse proxy may share one limit across its
clients until trusted proxy handling is deliberately configured.

## GET /auth/me

Send `Authorization: Bearer <token>` (case-insensitive scheme). Cookies/query/body
tokens are not authentication mechanisms. Success is **200** with the current
user shape above. Missing, malformed, unknown, revoked or expired tokens give 401.
At exactly expiresAt the session is invalid. Role and memberships are queried
fresh from PostgreSQL on each request, not copied from stale login claims.

## POST /auth/logout

Send the Bearer header; no body is needed. A syntactically valid token is revoked
server-side and returns **204** with no body. Repeating logout, or using an
unknown/expired but syntactically valid token, also returns 204. Missing/malformed
tokens give 401. Revocation affects only this session.

## Persistence and browser behavior

Migration 002_auth_sessions.sql adds a session table with SHA-256 token hashes,
user foreign keys, creation/expiry/revocation times and indexes. Raw tokens are
not persisted. Sessions survive API restarts; deleting a user removes its
sessions. SQL uses parameters.

React stores only the opaque token and its original expiry in per-tab
`sessionStorage`, allowing reloads to restore the session. It calls `/auth/me`
before rendering authenticated pages; roles/class membership are never restored
from cached identity. Restore does not extend expiry or create a fresh login.
Expired, malformed or server-rejected credentials are removed. Network/server
failures show a retry screen and retain the credential until retry or explicit
sign-in again. Restoration is cancellable and times out after ten seconds.
Successful logout, explicit local clear and expiry clear the saved credential.
No passwords, user profiles or tokens in localStorage/cookies are stored.
If browser storage is blocked, login falls back to memory only. UI guards improve
navigation; the backend independently enforces access. Use HTTPS in deployment.

Registration, password reset/change, email verification and refresh tokens are
outside this step. A future password-change flow must define session revocation.
Expired/revoked session rows remain until a future maintenance task removes them.

## Test accounts and verification

Run `npm run db:migrate`, then `npm run db:seed` at root. The seed creates five
synthetic accounts and three classes. TA1 belongs to class-pa3-a and class-pa3-c;
TA2 belongs to class-pa3-b; both students remain in class-pa3-a.
Generated passwords exist only in ignored
`.secrets/test-accounts.json`. Reruns preserve passwords and abort on conflicting
identities rather than reset them. There is no public registration endpoint.
See [database setup](../database.md).

The auth contract tests cover passwords, validation, login/me/logout, token hash
storage, expiry/revocation, current authorization, throttling and safe errors.
Credentials are generated per run rather than hardcoded fixtures. PostgreSQL
tests also verify seed idempotence, session persistence, role/class isolation and
login-to-create-lab behavior with the real repository. No live model is called.

References: [Node crypto](https://nodejs.org/docs/latest-v22.x/api/crypto.html),
[OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html),
[OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
