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
backend URLs. It is currently a navigable scaffold, not a completed product flow.
Backend `.env` loading resolves the root file independent of workspace cwd.
By default, authentication rejects every credential until a real authenticator
is integrated. To explore synthetic data, set `LAB_GRADER_DEMO=1` in `.env` and run:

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
npm run db:check
npm run test:db
```

The create-lab endpoint is implemented with PostgreSQL persistence and contract
tests. The HTTP entry point loads root `.env` and `.env.database` and wires
`DATABASE_URL` to the app-role repository. Production authentication and seed
accounts remain pending: the injected authenticator must supply a stable
database `userId`, and `demo-ta` remains a PA2 review-only synthetic credential.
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
