# LeeTKOB architecture

This repository is an npm workspace containing a React frontend and an Express
backend. Node.js 22.12+ (within Node 22), TypeScript and one root lockfile are used.
Install from the root with `npm ci`; do not maintain separate app lockfiles.

## Directory map

```text
apps/
  frontend/
    src/
      app/                 React shell, browser routing, overview page
      features/
        auth/              Login/logout, in-memory session context and API adapter
        classes/pages/     Class page scaffold
        labs/              TA lab creation form and API adapter
        submissions/       Student source form, queued receipt and own lookup
        reviews/           Review page scaffold, public API types/client
      components/          Reusable presentation components
      lib/                 HTTP client; no SQL or server secrets
      styles/              Global styles
  backend/
    src/
      app.ts               Express composition; no listener or SQL
      app.types.ts         Injected application dependencies
      index.ts             HTTP process entry point
      config/              Root-relative environment and filesystem paths
      modules/
        auth/              Principal types and existing TA middleware
        classes/           Planned; no class endpoints yet
        labs/              Create-lab HTTP layers, PostgreSQL repository and types
        submissions/       Student intake/receipt API and PostgreSQL job queue
        reviews/           Router/controller/validation/service/repository/types
      db/                  Shared pool, transaction helper, migration runner
      shared/http/         Problem Details and error middleware
      fixtures/            Explicit synthetic PA2 demo dependencies
      worker/              Queue repository, result validation and orchestration
      checker/             Hard rules, Gemini adapter, schema/evidence/timeout guards
      judge/               Sandbox core, Docker driver and bounded compiler/runtime
    tests/                 HTTP contracts and process startup tests
    integration/           Real PostgreSQL integration tests
db/migrations/             Versioned SQL, unchanged by this reorganization
docker/                    PostgreSQL initialization and C++17 compiler image
scripts/                   Root database administration commands
docs/                      Contracts, architecture, setup and evidence
compose.yaml               PostgreSQL infrastructure
```

Paths marked planned are future locations and have no tracked files yet. Module
documentation is centralized here rather than in individual README files.
Login/logout and TA lab creation now run end to end.
Student intake persists source plus a job atomically. Worker queue claim/recovery
and orchestration are implemented with the Docker judge and a standalone CLI.
Gemini semantic checks are wired after AC and hard rules. The TA queue uses
PostgreSQL snapshots, stable pass sampling and audited human decisions; publishing
and the standalone eval checker command remain to be built. The sandbox
policy/verdict/lifecycle core has fake-driver unit tests. Bounded CLI transport
and owned Docker container creation/removal also have actual Docker checks.
Compile/run transfer and resource/cleanup cases now execute real C++ in Docker;
the nine dedicated attacks and scoped orphan reconciliation run in Docker CI.

## Backend modules

Organize by business capability. Within a module, separate responsibilities when
they exist:

```text
routes -> middleware/validation -> controller -> service -> repository -> PostgreSQL
```

- Routes register URLs and middleware; preserve the documented validation order.
- Controllers map HTTP requests/results/errors; they do not contain SQL.
- Validation checks request shapes and field rules.
- Services coordinate business policy and use repositories; avoid Express types.
- Repositories own data access and transaction boundaries; avoid HTTP objects.
- Types define module contracts. Share only what another module actually needs.

The `reviews` module demonstrates these layers and preserves the exact PA2 URL,
403/404 behavior, pagination and public schema. Its repository still adapts
injected in-memory data. The `labs` module now implements the create-lab endpoint
with a router, bounded post-authorization JSON parser, strict validation,
controller, service and PostgreSQL repository. The store is injectable for
network-free HTTP tests; production uses the PostgreSQL adapter.

Authentication middleware supports async PostgreSQL session resolution while
preserving injected resolvers for contract tests. Database passwords use scrypt;
only session token hashes are persisted. Roles/classes are read fresh on each
request. Demo tokens remain synthetic/opt-in. Server authorization is mandatory
regardless of frontend navigation. See [auth contract](contract/auth.md).

## Frontend features

`app/router.tsx` composes feature pages. Each feature can own its `pages/`,
`components/`, `api.ts` and `types.ts` as needed. Put reusable UI in `components/`
and shared HTTP behavior in `services/`. Features must not import backend
modules or database clients. ESLint rejects backend imports from browser source.

Redux Toolkit owns shared client state. The store lives in `src/store/store.ts`,
with typed `useAppSelector` and `useAppDispatch` hooks in `src/store/hooks.ts`.
Feature slices own the account profile, session restoration status and light/dark
theme. TanStack Query owns API data and mutations. Form values, editor state and
other state specific to one screen stay in React. Shareable filters use the URL.

Export `select...` functions alongside their feature slice and use them with
`useAppSelector`, for example `useAppSelector(selectTheme)`. Dispatch `set...`
actions to assign a supplied value, for example `dispatch(setTheme("dark"))`.
`setSessionProfile` updates the profile and marks restoration ready together.

`AuthProvider` verifies the restored session with `/auth/me` and supplies the
existing login and logout commands. The access and refresh tokens stay in the
tab's session storage with an in-memory fallback. Redux actions and state carry
only the account profile and restoration status. The theme uses the existing
`leetkob_theme` local storage key. Express enforces permissions for every API
request.

## Local commands

From the root, use two terminals:

```sh
npm run dev:backend
npm run dev:frontend
```

The backend uses `http://127.0.0.1:3000`; frontend uses
`http://127.0.0.1:5173`. `npm run dev` remains an alias for backend development.
The frontend development proxy forwards `/api/labs/...` to backend `/labs/...`.
There is no change to the backend API contract and no wildcard CORS permission.
For isolated local verification, set shell `DEV_API_TARGET` before starting Vite
to proxy to another backend port (for example http://127.0.0.1:3300). This variable
is dev-server configuration, not a browser token or database secret.

```sh
npm run lint
npm run format:check
npm run typecheck
npm run test
npm run test:db
npm run build
```

Root typecheck/build commands run both apps. HTTP tests and integration tests
belong to the backend workspace. Database commands still run from root, including
`db:init`, `db:up`, `db:migrate` and `db:check`. Backend environment loading finds
the root `.env` independent of workspace working directory; both the HTTP entry
point and database commands also load root `.env.database`. Shell variables
retain precedence.

The full HTTP suite includes the implemented create-lab contract tests with a
synthetic store. Real database HTTP tests separately verify persistence, rollback
and authorization changes after preflight. CI retains the four named quality
checks, the database job, and the build job for both apps.

## Build and deployment boundaries

`npm run build` produces `apps/backend/dist/` and `apps/frontend/dist/`. Start the
compiled backend with root `npm start`; use `npm run preview:frontend` only for
local inspection, not as the production web server.

For the future VPS deployment, serve frontend static output through a reverse
proxy such as Nginx, configure browser-route fallback to `index.html`, and proxy
`/api/` to Express while stripping that prefix. Database ports remain private.
Deploy the root workspace and migrations alongside backend output so the migration
runner can locate `db/migrations/` in the same source/compiled layout.

Only public browser configuration belongs in frontend `VITE_*` variables. The
frontend defaults to same-origin `/api`; never place database passwords or model
keys there. PostgreSQL has its own persistent volume and ignored secrets.

`worker/worker.service.ts` exports `runWorker` for a separate process owner to
inject a `WorkerQueue`, judge adapter and shutdown signal. It imports no HTTP app.
The PostgreSQL repository uses short transactions and claim-token/lease fencing;
the judge runs outside database transactions. Unit and database tests cover
cancellation, retry limits and stale results. A child-process fixture proves
kill/restart recovery using a fake judge in a disposable test database only.
`worker/index.ts` is the standalone process entry point. `worker.runtime.ts`
performs database/image preflight, wires the real Docker judge, sweeps expired
scoped containers and drains Docker operations on shutdown. Run it with
`npm run worker:dev` or build then `npm run worker` in a separate terminal.
Real Docker worker integration checks additionally exercise forced-kill recovery,
graceful shutdown and startup failure before claiming jobs.
The sandbox must receive neither database/model secrets nor the Docker socket.
Queue engine tests do not prove sandbox isolation or the nine attack requirements.
