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
submission/judging/publishing flow remains pending.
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

## Quality checks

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
