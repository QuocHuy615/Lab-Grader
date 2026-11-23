# LeeTKOB / Lab-Grader

React + TypeScript frontend and Express 5 + TypeScript backend in one npm
workspace. The backend is organized by business modules. See
[architecture](docs/architecture.md) for the directory map and module boundaries.

## Development

Use Node.js 22.12+ (within Node 22) and npm. Install all workspaces from the root
with `npm ci`; keep one root lockfile.

For a fresh checkout, create local configuration:

```powershell
Copy-Item .env.example .env
```

Add an uncommented `LAB_GRADER_DEMO=1` line in `.env` to enable the synthetic demo data.
The application automatically reads `.env` from the working directory for both
`npm run dev` and `npm start`. Existing shell environment variables take priority.
The file is optional; without it, defaults and shell variables apply.
Git ignores `.env`; commit only the `.env.example` template.

```sh
npm run dev
npm run dev:frontend
npm run build
npm start
```

Run the backend (`npm run dev` or `npm run dev:backend`) and frontend
(`npm run dev:frontend`) in separate terminals from the repository root.
The backend listens at `http://127.0.0.1:3000`; `PORT` overrides the port.
The frontend uses `http://127.0.0.1:5173` and proxies `/api/` to the unchanged
backend URLs. Login/logout and TA lab creation are connected to the API; the
student submission intake now commits source and a durable judge job together.
Worker queue claiming/recovery is implemented with an injected judge adapter.
Production sandbox judging, worker CLI and publishing remain pending.
Backend `.env` loading resolves the root file independent of workspace cwd.
Authentication uses PostgreSQL sessions when DATABASE_URL is configured. Run
migrations and seed accounts below, then use the login page. To explore the old
synthetic PA2 queue, set `LAB_GRADER_DEMO=1` in `.env` and run:

```powershell
npm run dev
```

In a second terminal:

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:3000/labs/lab-01/review-queue?page=1&pageSize=20" -Headers @{ Authorization = "Bearer demo-ta" }
```

`demo-ta` is a public demo credential for synthetic data only. Stop the server
with Ctrl+C. Set `LAB_GRADER_DEMO=0` in `.env` to disable demo mode on the next run.
See [the review queue contract](docs/contract/review-queue.md) for schema, errors,
permissions, pagination, implementation boundaries and the CI break procedure.

## PostgreSQL for PA3

Database setup, generated secrets, migrations and VPS commands are documented in
[the PostgreSQL guide](docs/database.md). Start locally with:

```sh
npm run db:init
npm run db:up
npm run db:migrate
npm run db:seed
npm run db:check
npm run test:db
```

The create-lab endpoint is implemented with PostgreSQL persistence and contract
tests. The HTTP entry point loads root `.env` and `.env.database` and wires
`DATABASE_URL` to the app-role repository and database session authenticator.
Generated test passwords are in ignored `.secrets/test-accounts.json`; do not
commit/share that file or include it in a submission zip. Seed creates one admin,
two TAs in different classes and two students in the first TA's class. Reruns do
not rotate passwords. demo-ta remains a PA2 review-only synthetic token. Browser
tokens are kept in memory, so refreshing requires login again. See the
[authentication contract](docs/contract/auth.md).
See [the create-lab contract](docs/contract/create-lab.md) for request/response.

## Try student submission locally

1. Start Docker and run `npm run db:up`, `npm run db:migrate`, then
   `npm run db:seed` if accounts have not been seeded.
2. Start the backend and frontend in separate terminals. Restart an existing
   backend process to load the new submission router and database adapter.
3. Sign in as TA1, create an open lab in class-pa3-a, and copy its displayed lab
   ID or submission link.
4. Sign out, sign in as student1 or student2, then open **Bài nộp** (or follow the
   shared link). Paste the lab ID and C++17 source, or select a UTF-8 file, at most
   64 KiB. Submit once and keep the returned submission ID.
5. Use **Tải trạng thái** to read your receipt again. Another student's receipt
   is not accessible. Refresh requires login again; paste the saved submission ID
   in the lookup form afterward.

POST `/labs/{labId}/submissions` returns 202 only after the original source and
unique `judge_jobs` row commit together. GET `/submissions/{submissionId}` returns
only the submitting student's safe processing receipt. See
[the submission contract](docs/contract/submissions.md) for the complete policy,
including FAQ references and deadline boundaries.

**Current boundary:** jobs in the development application remain queued until the
production sandbox adapter and worker CLI are connected. The worker queue engine
now implements atomic claims, heartbeats, lease recovery, three-attempt retry
limits and one effective stored result. See [the worker contract](docs/contract/worker.md).
`npm run test:db` includes process restart tests with a fake judge confined to a
random disposable test database; do not run that fixture against development data.
No compilation, sandbox run, model call, constraint verdict or grade is produced
by this intake. The screenshot in
`docs/evidence/pa3-local-submission-queued.jpg` shows local intake, not deployment
or CI evidence.

## Quality checks

The C++17 compiler image is available as the first sandbox step. Build with
`npm run judge:build` and verify with `npm run test:judge-image` (Docker required).
See [judge image setup and scope](docs/judge-image.md). The Docker sandbox driver
now compiles and runs C++ in tests; development submissions remain queued until
production worker wiring and the complete attack suite are ready.
The [sandbox contract](docs/contract/sandbox.md) now defines the container policy,
verdict mapping and lifecycle core, covered by fake-driver unit tests. The real
Docker driver has separate opt-in checks: run `npm run test:sandbox` after building
the image. These exercise compilation, executable transfer, test verdicts,
resource exhaustion and cleanup. All nine dedicated attack submissions remain
pending, as do model checking and the worker CLI.
The bounded CLI and owned create/remove layer now have additional unit coverage
and real Docker lifecycle checks: run `npm run test:docker-containers` after
building the image. This checks actual policy settings and whole-container
removal, not adversarial C++ execution.

Run the same four commands locally as in GitHub Actions:

```sh
npm run lint
npm run format:check
npm run typecheck
npm run test
npm run build
```

Use `npm run format` to apply formatting. Lint warnings fail the check.
Tests launch the real HTTP entry point with demo mode on/off and verify the review
queue contract over HTTP. No external service or database is needed. Both contract
and smoke tests run in the existing required `test` CI job.
Typecheck and build cover both apps. Output is `apps/backend/dist/` and
`apps/frontend/dist/`. Root `npm start` runs the compiled backend;
`npm run preview:frontend` previews the frontend build locally.

## CI and branch protection

CI runs on every pull request and on pushes to `main` or the `pa2`/`pa3` tags, with checks named
`lint`, `format:check`, `typecheck`, and `test`.
An additional `database` job checks migrations and real PostgreSQL integration.
A separate `build` job checks both application builds. Frontend configuration may
contain public API URLs, never database credentials or model keys.

Branch protection is managed separately from the workflow. This refactor does
not change remote rules or claim passing remote checks. Historical PA2 merge-gate
evidence is recorded in [PA2.md](PA2.md).
