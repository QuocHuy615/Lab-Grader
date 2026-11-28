# PostgreSQL setup for PA3

PostgreSQL runs in Docker on your computer or the Linux VPS you already rented.
Supabase and a separate database server are not required. The create-lab HTTP
endpoint now uses this database through the app-role repository. The PA2 review
queue still uses its injected data adapter. Login now uses hashed passwords and
database sessions, with an explicit seed command for synthetic test accounts.

## Prerequisites

- Node.js 22.12+ (within Node 22) and the locked npm dependencies (`npm ci`).
- Docker Engine with the Compose plugin on Linux, or running Docker Desktop with
  Linux containers on Windows.
- Run commands from the repository root.

## Windows development

```powershell
npm ci
npm run db:init
npm run db:up
npm run db:migrate
npm run db:seed
npm run db:check
npm run test:db
```

`db:init` generates two random 256-bit passwords, stores them in `.secrets/`, and
creates `.env.database` with host connection URLs. Existing files are not
overwritten. Neither password values nor connection URLs are printed. Git ignores
both locations; never share their contents, include them in the submission zip,
or copy them into `.env.example`. Restrict the Windows folder to your account
using Windows permissions; Unix mode bits are not a Windows ACL.

On Linux, `.secrets/` is mode 0700 and `.env.database` is created with mode 0600.
Individual secret files are mode 0444 so the PostgreSQL container's different UID
can read Compose's file mounts; other host users cannot traverse the 0700 parent
directory. Keep that directory private. If config already exists but a secret is
missing, init fails instead of silently generating a replacement password.

If port 5432 is already in use, select a free port **before the first init**:

```powershell
$env:POSTGRES_PORT = "5433"
npm run db:init
npm run db:up
```

Changing an existing installation's port requires updating `POSTGRES_PORT` and
both URLs in the ignored `.env.database` consistently. Running init again does
not edit existing configuration or rotate database passwords.

## Linux VPS

After the code is on the VPS and Node.js 22.12+ is installed, run as `deploy`:

```bash
npm ci
npm run db:init
sudo docker compose --env-file .env.database up -d --wait db
npm run db:migrate
npm run db:seed
npm run db:check
```

Use `sudo docker` on the VPS as in the previous setup; membership in the Docker
group is not needed. Generate new secrets on the VPS rather than copying local
development secrets. No remote action is performed just by adding these files
to Git. The commands above initialize a new database; they do not deploy the API
or replace an existing database.

The host-side PostgreSQL port is bound to `127.0.0.1` only. Do not add a UFW rule
for 5432 or change the binding to `0.0.0.0`. A backend running on the VPS host
connects through the generated URL. A future containerized backend must connect
to service `db:5432` on the Compose network using a separately configured URL;
`127.0.0.1` inside a container refers to that container itself.

## Commands and configuration

| Command              | Purpose                                                                |
| -------------------- | ---------------------------------------------------------------------- |
| `npm run db:init`    | Generate ignored local credentials once                                |
| `npm run db:up`      | Start PostgreSQL and wait until healthy; Docker privileges required    |
| `npm run db:down`    | Stop PostgreSQL without removing its volume                            |
| `npm run db:migrate` | Apply pending migrations with the database owner                       |
| `npm run db:check`   | Check connection and lab-table access with the app role                |
| `npm run db:seed`    | Seed five synthetic accounts and three classes; keep passwords private |
| `npm run test:db`    | Run real PostgreSQL integration tests in a temporary database          |

Database scripts and the HTTP entry point load optional root `.env` first, then
`.env.database`; existing shell environment variables take precedence over both.
The entry point wires `DATABASE_URL` to the PostgreSQL lab store, closes the pool
on graceful shutdown, and keeps the existing PA2 review data adapter. Normal login
uses PostgreSQL sessions. Without DATABASE_URL, protected access fails closed.
`demo-ta` only
supports the existing synthetic review queue and is not a database TA identity.

| Variable                  | Purpose                                                                      |
| ------------------------- | ---------------------------------------------------------------------------- |
| `POSTGRES_PORT`           | Loopback host port; generated default is 5432                                |
| `DATABASE_URL`            | Application role `leetkob_app`; no schema/role/database creation permissions |
| `DATABASE_ADMIN_URL`      | Owner role `leetkob_owner`; migration/admin tasks only                       |
| `DATABASE_TEST_ADMIN_URL` | Optional integration-test owner connection override                          |
| `DATABASE_TEST_URL`       | Optional integration-test app connection override                            |

The database is `leetkob`, with application tables in schema `leetkob`. The
official PostgreSQL image initializes roles on an empty volume. Secrets are
mounted only into the trusted database container; the init script creates the app
role and revokes public database/schema access. The owner is an administrative
role supplied by the image, not a runtime API identity. App access is backend-only
SQL with explicit grants; there is no Supabase Data API or browser database
access. Role and class authorization must still be enforced by the API.

Never pass `.env`, `.env.database`, these Docker secrets, the database volume or
the Docker socket to a student-code sandbox. The database's data volume and init
script mounts are for a trusted PostgreSQL service, not the judge sandbox.

## Schema and migrations

`db/migrations/001_lab_foundation.sql` creates:

- `users`: unique normalized email, password hash and admin/TA/student role.
- `classes` and `class_memberships`: classes and their members.
- `labs`: class ownership, creator, statement, opening/deadline and execution limits.
- `constraints`: stable lab-local IDs, order and integer deduction hundredths
  (`300` means 3.00 marks).
- `test_cases`: private input/output text with stable IDs and order.

Foreign keys, uniqueness, scalar bounds and indexes are enforced by PostgreSQL.
The create-lab API validates the complete request, aggregate limits, current
deadline and minimum test/constraint counts. Class/role authorization is checked
before parsing the body and again in the creation transaction. The database does
not execute tests or automatically create grades.
Migration `002_auth_sessions.sql` adds hashed session tokens and their timestamps.
Migration `003_submissions_queue.sql` adds immutable source submissions and a
unique durable job per submission, with an index for queued jobs and deterministic
latest-attempt ordering. The API commits both rows together.
Migration `004_worker_leases.sql` adds claim tokens, leases, retry scheduling,
fixed infrastructure failure reasons and `judge_results`. Result insertion and
job completion commit together; a stale/expired worker cannot complete a job.
Migration `005_hard_rule_reports.sql` adds nullable internal hard-rule reports
to Accepted judge results. The worker validates exact source evidence and current
constraint snapshots before atomic storage. Existing results retain NULL and
must be rechecked before any future TA constraint review. No mark is published.
Migration `006_semantic_reports.sql` adds private semantic_review snapshots and
the persistent model_lab_usage call counter. Concurrent reservations atomically
enforce the configured per-lab request limit; the application role cannot delete
the usage counter. Failed/uncertain calls consume their reservation. This is a
call allowance, not yet monetary accounting. Provider keys are never stored here.
Migration `007_ta_review.sql` adds a random seed to judge results and separate
review_decisions/review_events tables. The queue projects latest counted AC
reports without mutating them; completed human decisions disappear from pending
queue only while their revision matches. Audit events are insert-only for the
application role. No grade/publication column or model call is involved.
The standalone Docker worker is available with `npm run worker:dev`, after
`npm run judge:build`. It uses the configured database and runs separately from
the API. Starting it can consume existing eligible jobs. Lease fencing still
protects against stale completions after restart. Nine sandbox attacks run in CI;
`npm run test:worker-docker` checks real worker recovery in a random disposable
database. Fake-judge tests also use disposable databases only.
See [worker contract](contract/worker.md).
For the intake API, see [submission contract](contract/submissions.md).
For account/session details, see
[the auth contract](contract/auth.md).

To inspect submitted source and jobs in DBeaver/psql, use the app role and query:

```sql
SELECT s.submission_id, s.lab_id, s.student_id, s.submitted_at, j.status
FROM leetkob.submissions s
JOIN leetkob.judge_jobs j USING (submission_id)
ORDER BY s.submitted_at DESC, s.submission_no DESC;
```

Do not expose this trusted database query to browsers. Student APIs restrict
receipts to the current student and do not return source, private tests or job IDs.

## Synthetic account seed

The seed command generates random passwords into ignored
`.secrets/test-accounts.json` (mode 0600 on Linux). Open that file locally to read
the passwords; they are never printed by the command. Keep it out of Git and the
submission zip. Generate separate passwords on the VPS when deploying.

| Account               | Role    | Class                                    |
| --------------------- | ------- | ---------------------------------------- |
| admin@leetkob.test    | admin   | Creates/owns the three synthetic classes |
| ta1@leetkob.test      | ta      | class-pa3-a, class-pa3-c                 |
| ta2@leetkob.test      | ta      | class-pa3-b                              |
| student1@leetkob.test | student | class-pa3-a                              |
| student2@leetkob.test | student | class-pa3-a                              |

Seed runs in one transaction with an advisory lock. It preserves matching users,
passwords and class owners, aborts on conflicting identities rather than taking
them over, and restores the five expected test memberships. It does not delete
other data or run automatically at API startup. Do not delete/regenerate the
credential file for an existing seed; that is not a password-rotation mechanism.

To try the local UI, restart the backend after migrations, start the frontend,
open `/login` and use TA1. The class selector offers class-pa3-a and class-pa3-c. Create
a lab with constraints/tests; success reflects committed PostgreSQL data. Logging
out invalidates that session server-side. Reloading the same tab restores an unexpired session by validating it with
/auth/me; it does not extend the original one-hour expiry. Students/admin can log in but
cannot create labs. Current screenshots in `docs/evidence/pa3-local-*` document
local tests only, not public deployment evidence.

## Repository implementation

`apps/backend/src/modules/labs/lab.repository.ts` provides `createLab(pool, input, clock?)` for
validated API input. It rechecks the class, current database role and membership
inside one transaction; row locks protect that authorization until commit. It
creates the lab, ordered constraints and private tests, stores deductions as
integer hundredths, and returns only the public CreatedLab fields after commit.
The clock defaults to server time and can be injected for tests. The repository
is not an HTTP validator or authenticator; its actor ID must come from trusted
server authentication. The implemented HTTP layer maps missing classes and
denied access via `LabCreationError` to 404/403. Unexpected SQL failures propagate for safe HTTP error
handling and roll back the entire operation.

The migration runner records checksums in `public.schema_migrations`, serializes
concurrent runners with a session advisory lock, and commits each SQL file and its
history row atomically. CRLF is normalized to LF for checksums. Never edit an
applied migration; add the next numbered SQL file. An unapplied migration that
failed and rolled back can be corrected before retrying. There is no automatic
destructive down-migration command.

Integration tests use a real PostgreSQL server and two real database roles. They
create a random `leetkob_test_<hex>` database, then drop only that database. They
require loopback URLs and do not truncate the configured development database.
They verify migrations/concurrent runners/checksums, limited app privileges,
transaction rollback, constraints and stored text through a fresh connection.
Repository tests also verify class/role authorization, generated IDs, exact test
contents, deduction conversion, rollback on a later insert failure and concurrent
revocation. These observe database blocking rather than rely on fixed sleep
timing to assume a transaction has started.
They are separate from the network-free HTTP/unit checks and have their own CI
job. Missing PostgreSQL makes `test:db` fail; it is not silently skipped.

## Persistence and backups

Compose uses the named volume `leetkob_postgres_data`. Stopping or recreating the
database container preserves this volume. Do not delete it, run
`docker compose down -v`, or rename the Compose project without planning a data
migration. Changing files in `.secrets/` does not change passwords in an existing
database; password rotation requires a coordinated database/config update.

To check a restart locally:

```powershell
docker compose --env-file .env.database restart db
npm run db:up
npm run db:check
```

A volume is not a backup. For a manual backup on the Linux VPS:

```bash
mkdir -p .backups
chmod 700 .backups
sudo docker compose --env-file .env.database exec -T db \
  pg_dump -U leetkob_owner -d leetkob -Fc > .backups/leetkob.dump
chmod 600 .backups/leetkob.dump
```

This overwrites that backup filename; use dated filenames for retention and copy
backups off the VPS. `.backups/` is ignored by Git. Restoration is a separate
reviewed operation; do not test restore over a live course database.

## Official references

- [PostgreSQL official Docker image](https://hub.docker.com/_/postgres)
- [node-postgres transactions](https://node-postgres.com/features/transactions)
- [Docker port publishing and firewall behavior](https://docs.docker.com/engine/network/packet-filtering-firewalls/)
