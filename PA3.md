# PA3 — LeeTKOB Submission Notes

## 1. Public Deployment

- **URL:** `<https://labgrader.pro.vn>`
- **Screen recording (<= 5 minutes):** `<TODO: https://link-to-recording>`

> Keep the deployment running from the PA3 deadline until PA4 marks are released.

## 2. Synthetic Test Accounts

These accounts hold synthetic test data only and are intentionally provided for grading on the public deployment (with API spending cap enforced on the server).

| Role      | Code       | Email                   | Password                           | Class(es)                    |
| --------- | ---------- | ----------------------- | ---------------------------------- | ---------------------------- |
| Admin     | `AD001`    | `admin@leetkob.test`    | `uX7qeWKAYg5e6O294CmmOYHp2Tv4FC8f` | —                            |
| TA 1      | `GV001`    | `ta1@leetkob.test`      | `12rBXJqfh5RCDQfXx6UYtnxMCeg6RW3p` | `class-pa3-a`, `class-pa3-c` |
| TA 2      | `GV002`    | `ta2@leetkob.test`      | `5hJ35q9oc8iGBsJvIaid0lAD6i15I0vr` | `class-pa3-b`                |
| Student 1 | `23120001` | `student1@leetkob.test` | `I-nUYnwIrq-KWON9Au3CMVxbQ_3nmn44` | `class-pa3-a`                |
| Student 2 | `23120002` | `student2@leetkob.test` | `CGc26bqkV6DDfO9kKxdlf18GROBZmBP4` | `class-pa3-a`                |

## 3. Repository, Tag, and CI Run

- **Public repository:** `<https://github.com/QuocHuy615/Lab-Grader>/<repo>>`
- **Submitted tag:** `pa3`
- **CI run on `pa3` tag (including sandbox attack tests and `checker-model-off`):** `<TODO: https://github.com/<owner>/<repo>/actions/runs/<run-id>>`

## 4. Checker Command, Docker Build, and `MODEL_OFF=1` Switch

Build the judge sandbox image and checker image:

```sh
npm run judge:build
docker build -f docker/checker/Dockerfile -t leetkob-checker:pa3 .
```

Run the checker CLI directly with `MODEL_OFF=1` (no network calls; runs syntax-aware AST hard rules and emits `unsure` for semantic constraints):

```sh
MODEL_OFF=1 npm run checker -- --data eval/official --predictions output/checker/dev-off.jsonl
node eval/official/eval.mjs --data eval/official --predictions output/checker/dev-off.jsonl --json output/checker/dev-off.eval.json
```

Run the containerized checker with network disabled (`--network none`) and resource limits:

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

## 5. Committed Dev-Set Evaluation Runs

- **Real-model dev-set run (`eval/runs/ckey-2026-11-24`):**
  - Predictions: `eval/runs/ckey-2026-11-24/predictions.jsonl`
  - Scorer report: `eval/runs/ckey-2026-11-24/eval-report.txt` and `eval/runs/ckey-2026-11-24/eval-summary.json` (independent rescore: `eval/runs/ckey-2026-11-24/rescored-summary.json`)
  - Call log & metadata: `eval/runs/ckey-2026-11-24/predictions.jsonl.calls.jsonl`, `eval/runs/ckey-2026-11-24/predictions.jsonl.report.json`, `eval/runs/ckey-2026-11-24/run.json`
  - Reported metrics (47 solutions, 102 pairs): 0 wrongful deductions, 36/37 caught (97.30%), 1/102 unsure (0.98%), 0 missing, `eval.mjs` exit 0.
- **Model-off baseline (`eval/runs/model-off-2026-11-24`):**
  - Predictions: `eval/runs/model-off-2026-11-24/predictions.jsonl`
  - Scorer report: `eval/runs/model-off-2026-11-24/eval-report.txt` and `eval/runs/model-off-2026-11-24/eval-summary.json`
  - Reported metrics: 0 wrongful deductions, 15/37 caught (40.54%), 47/102 unsure (46.08%), 0 missing.
- **Own labelled cases (`eval/own` and `eval/runs/ckey-own-2026-11-24`):**
  - 5 labelled C++ cases (10 pairs), including traps and prompt-injection tests: 0 wrongful deductions, 100% recall, 0 unsure.
