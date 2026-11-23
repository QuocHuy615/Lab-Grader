# Auth module

Owns login/me/logout routes, validation/controllers, password hashing, session
service/repository, seeding and async TA middleware. PostgreSQL stores scrypt
password hashes and SHA-256 session token hashes. Roles/classes are queried fresh,
never taken from user-editable role/ownership fields. The injectable resolver
still supports PA2 tests/demo. See root `docs/contract/auth.md`.

Run root `npm run db:seed` for synthetic accounts; passwords remain in ignored
local configuration.
