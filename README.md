# LeeTKOB / Lab-Grader

React + TypeScript frontend and Express 5 + TypeScript backend in one npm workspace. See [architecture](docs/architecture.md), [database guide](docs/database.md), and [contracts](docs/contract/).

## Prerequisites & Setup

- Node.js 22.12+, npm, Docker Engine (for PostgreSQL, C++17 sandbox, and checker image).

```sh
npm ci
```

Create a root `.env` from `.env.example` (never commit `.env` or `.secrets/`):

```dotenv
PORT=3000
FRONTEND_URL=http://127.0.0.1:5173
LAB_GRADER_DEMO=0
MODEL_OFF=1
# For live model calls:
# MODEL_OFF=0
# MODEL_PROVIDER=ckey   # or gemini
# CKEY_API_KEY=<key>
# CKEY_MODEL=dungcsnd113/gemini-flash-3.8
# MODEL_TIMEOUT_MS=30000
# MODEL_LAB_CALL_LIMIT=200
```

## Database & Local Development

```sh
npm run db:init
npm run db:up
npm run db:migrate
npm run db:seed
npm run judge:build
```

Run backend, frontend, and worker:

```sh
# All-in-one dev launcher:
npm run dev:all

# Or separately / production:
npm run build
npm start          # backend at http://127.0.0.1:3000
npm run worker     # standalone judge/checker worker
```

## Quality Checks & Tests

CI-equivalent checks (runnable offline after `npm ci`):

```sh
npm run lint
npm run format:check
npm run typecheck
npm run test
npm run build
```

Database & Docker sandbox checks:

```sh
npm run test:db
npm run judge:build
npm run test:judge-image
npm run test:docker-containers
npm run test:sandbox
npm run test:attacks
npm run test:orphans
npm run test:hard-rules
npm run test:source-preparation
npm run test:worker-docker
```

## Standalone Checker & Evaluation

Build the offline checker image, live held-out checker image, and judge image:

```sh
npm run judge:build
docker build -f docker/checker/Dockerfile -t leetkob-checker:pa3 .
docker build -f docker/checker/Dockerfile.live -t leetkob-checker:pa4 .
```

Run the live held-out checker container (requires `marking.env` and outbound HTTPS access **only** to `api.xah.io` when `MODEL_PROVIDER=ckey`, or `generativelanguage.googleapis.com` when `MODEL_PROVIDER=gemini`):

```sh
mkdir -p output/checker
timeout 30m docker run --rm --memory 512m --memory-swap 512m \
  --pids-limit 32 --cpus 1 --read-only --cap-drop ALL \
  --security-opt no-new-privileges=true --user "$(id -u):$(id -g)" \
  --mount "type=bind,source=$(pwd)/eval/official,target=/data,readonly" \
  --mount "type=bind,source=$(pwd)/output/checker,target=/output" \
  --env-file marking.env leetkob-checker:pa4 \
  --data /data --predictions /output/held-out.jsonl
```

Run the checker CLI with `MODEL_OFF=1` (AST hard rules only, `unsure` for semantic constraints, zero network calls):

```sh
MODEL_OFF=1 npm run checker -- --data eval/official --predictions output/checker/dev-off.jsonl
node eval/official/eval.mjs --data eval/official --predictions output/checker/dev-off.jsonl --json output/checker/dev-off.eval.json
```

Run the containerized `MODEL_OFF=1` checker (`--network none`):

```sh
mkdir -p output/checker
timeout 10m docker run --rm --network none --memory 512m --memory-swap 512m \
  --pids-limit 32 --cpus 1 --read-only --cap-drop ALL \
  --security-opt no-new-privileges=true --user "$(id -u):$(id -g)" \
  --mount "type=bind,source=$(pwd)/eval/official,target=/data,readonly" \
  --mount "type=bind,source=$(pwd)/output/checker,target=/output" \
  -e MODEL_OFF=1 leetkob-checker:pa3 \
  --data /data --predictions /output/docker-off.jsonl
```

Verify the checker contract in Docker: `npm run test:checker`.

## Committed Eval Runs & Cost Estimate

- **Model used:** `dungcsnd113/gemini-flash-3.8` via CKEY (`https://api.xah.io/v1/chat/completions`), 30s timeout.
- **Official dev set ([eval/runs/ckey-2026-11-24](eval/runs/ckey-2026-11-24)):** 47 solutions, 102 pairs (`55` hard-rule ban-list pairs, `47` semantic calls attempted → `46` validated responses + `1` timeout at `sort-merge/s06 C2`). Rescored with `eval/official/eval.mjs` (exit `0`): `0` wrongful deductions, `36/37` violations caught (`97.30%` recall), `1/102` unsure (`0.98%`).
- **Model-off baseline ([eval/runs/model-off-2026-11-24](eval/runs/model-off-2026-11-24)):** `0` wrongful deductions, `15/37` caught (`40.54%`), `47/102` unsure (`46.08%`).
- **Own labelled cases ([eval/own](eval/own), [eval/runs/ckey-own-2026-11-24](eval/runs/ckey-own-2026-11-24)):** Expanded to 11 C++ cases (22 pairs, covering `trap`, `disguised`, and `injection`). Initial PA3 5-case run (`ckey-own-2026-11-24`): `0` wrongful, `4/4` (`100%`), `0` unsure; full 11-case CI runs (`PA4.md`): `0` wrongful, `90.0%–100.0%` recall, `0.0%–4.5%` unsure.
- **80-submission lab cost estimate:** For a lab with 1 semantic constraint and 80 AC submissions (hard rules decided locally with 0 model calls), the worker makes `80 * 1 = 80` semantic model calls (or `80 * k` for `k` semantic constraints). Based on observed dev-set usage in `eval/runs/ckey-2026-11-24/run.json` (46 completed calls), per-call token usage averages are recorded in `run.json`; actual CKEY intermediary billing is unmeasured/unknown (`null` in `run.json`), and `MODEL_LAB_CALL_LIMIT` caps per-lab call count in PostgreSQL.
