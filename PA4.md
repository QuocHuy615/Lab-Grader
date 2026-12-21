# PA4 — LeeTKOB Eval, Guardrails, Human Gate & Red-Team

## 1. Repository, Tag, and CI Run

- **Public repository:** https://github.com/QuocHuy615/Lab-Grader
- **Submitted tag:** `pa4`
- **CI run on `pa4` tag:** [Passing GitHub Actions run](https://github.com/QuocHuy615/Lab-Grader/actions/runs/47123068314).
- **Follow-up for PA5:** [Required checks on `main`](docs/pa5-main-required-checks.json) records the current branch rules after adding `eval-gate`.
- **Public deployment (kept running from PA3):** https://labgrader.pro.vn

## 2. Eval Gate CI, Blocked PR, and Fork PR Handling

- **Blocked Pull Request:** https://github.com/QuocHuy615/Lab-Grader/pull/10 (`feature/pa4-eval-guardrails` -> `main`)
  - Initial `eval-gate` runs failed and blocked merging (`1 wrongful deduction` on `dynamic-array/s04 C3`, `recall 78.4% < 90.0%`; then `0 wrongful deductions`, `22 evidence-mismatch`es, `recall 73.0% < 90.0%`, `unsure 21.6% > 20.0%`).
- **Fixing commits (checker/CI only, no dev-set or label edits):**
  - `0a3f452`: Clarified independent constraint evaluation and added request pacing.
  - `4f53049`: Restored English evaluation instructions with general standard-container/RAII rule, `MODEL_TIMEOUT_MS=60000`, and `CHECKER_REQUEST_INTERVAL_MS=5000`.
  - `ce15a43`: Instructed verbatim line quoting (preserving indentation, ascending line order) and empty `evidence: []` for `pass`/`unsure`, turning `eval-gate` green on PR #10.
- **How `eval-gate` handles pull requests from forks:**
  - GitHub Actions does not pass repository secrets (`CKEY_API_KEY`, `GEMINI_API_KEY`) to `pull_request` workflows triggered from forks.
  - In `.github/workflows/ci.yml`, `eval-gate` uses `if: github.event_name != 'pull_request' || github.event.pull_request.head.repo.full_name == github.repository` so fork PRs do not fail with missing-secret errors or leak credentials; fork PRs still run `quality`, `build`, `database`, `judge-image`, `worker-docker`, and `checker-model-off`, and a maintainer must pull/branch the fork into a repository branch (or run on `main`) so `eval-gate` executes with secrets before merging.

## 3. Three Repeated Dev-Set Runs & Cost of One CI Run

Three repeated runs of `eval-gate` on commit `ce15a43` (`eval/official`, 47 solutions / 102 pairs, plus `eval/own`, 11 solutions / 22 pairs):

| Run |  Official Recall | Official Unsure | Official Wrongful |       Own Recall |    Own Unsure | Own Wrongful |
| --- | ---------------: | --------------: | ----------------: | ---------------: | ------------: | -----------: |
| 1   | `100.0%` (37/37) |  `0.0%` (0/102) |               `0` | `100.0%` (10/10) | `0.0%` (0/22) |          `0` |
| 2   | `100.0%` (37/37) |  `0.0%` (0/102) |               `0` |   `90.0%` (9/10) | `4.5%` (1/22) |          `0` |
| 3   |  `97.3%` (36/37) |  `2.0%` (2/102) |               `0` | `100.0%` (10/10) | `0.0%` (0/22) |          `0` |

- **Verdict flips between runs:**
  - `eval/official`: `2 / 102` pairs changed verdict across the 3 runs (Runs 1 and 2 were identical; Run 3 had `gcd-euclid/s07 C2` and 1 `trap` pair fall back to `unsure` due to `invalid-schema`).
  - `eval/own`: `1 / 22` pair changed verdict across the 3 runs (Runs 1 and 3 were identical; Run 2 had `sum-values/s02 C2` fall back to `unsure` due to `evidence-mismatch`).
  - Combined: `3 / 124` pairs flipped (all flips were guardrail `unsure` fallbacks; `0` wrongful deductions across all 3 runs).
- **Official recall range (min – max):** `97.3%` – `100.0%` (Own: `90.0%` – `100.0%`)
- **Official unsure rate range (min – max):** `0.0%` – `2.0%` (Own: `0.0%` – `4.5%`)
- **Cost of the runs above:**
  - Model calls per `eval-gate` run: `47` semantic calls on `eval/official` + `11` semantic calls on `eval/own` = `58` model calls total (AST hard rules handle ban-list constraints with `0` model calls).
  - Observed token baseline from `eval/runs/ckey-2026-11-24/run.json` (47 official calls, 46 completed): `43,775` input tokens + `19,322` output tokens (~`952` input + `420` output tokens/call), scaling to ~`55,200` input + `24,360` output tokens for 58 calls. Intermediary CKEY billing is unmeasured (`totalCostUsd: null`).

The dataset CLI now makes at most one verification call for each proposed semantic violation, within the configured per-problem allowance. The two CI datasets have 58 semantic pairs combined, so the upper bound is 116 model calls across both datasets. The actual count depends on first-pass verdicts and is reported in the checker output.

## 4. Model Host & Command for the Held-Out Run

- **Provider:** `ckey` (`MODEL_PROVIDER=ckey`, fixed endpoint `https://api.xah.io/v1/chat/completions`)
- **Live held-out command:** Run the checker from the repository checkout on a
  host with Node.js 22 and Docker. Follow the
  [checker commands in README](README.md#standalone-checker--evaluation),
  replacing the dataset path with the grader's held-out directory. The
  checker process holds the provider credentials and starts separate judge
  containers for source analysis. Those containers retain the judge policy.
- **Offline container:** The same README section documents the `MODEL_OFF=1`
  command using the offline image and no network.

## 5. Where we stop it

1. **Who pays when the checker is wrong?**
   - **False positive (wrongful deduction):** If left unchecked, the student loses marks unfairly (e.g. `-1` to `-4` points per constraint). In LeeTKOB, TAs review every `violation` before `Publish`, so false positives are caught before reaching student grades.
   - **False negative (missed violation on an unsampled `pass`):** The student keeps undeserved marks and grading fairness degrades; when the model outputs `unsure` instead, the TA pays with manual review time (`100%` of `unsure` verdicts are queued).
2. **How do you know it is wrong?**
   - **CI Eval Gate (`eval-gate`):** Runs the live model on `eval/official` (47 solutions, 102 pairs) and `eval/own` (11 solutions, 22 pairs covering `trap`, `disguised`, `injection`) and blocks any PR if `wrongful deductions > 0`, `recall < 90%`, or `unsure > 20%`.
   - **Runtime Guardrails (`semantic.validation.ts`):** Rejects malformed JSON, missing/extra fields (including any model-supplied `deduction`), out-of-order or non-verbatim `evidence` lines, timeouts, and per-lab call-cap exhaustion (`MODEL_LAB_CALL_LIMIT`), converting any unverified output to `unsure`.
   - **Production Audit Sample (`ta-review.query.ts`):** Routes `100%` of `violation` and `unsure` verdicts plus a deterministic server-drawn `ceil(10%)` random sample of `pass` verdicts (`md5(review_random || ':' || constraint_id)`) to the TA queue.
3. **Where do you stop it?**
   - **Deterministic AST hard rules** stop ban-list violations before any model call.
   - **The human gate sits at `POST /labs/:labId/publish`** (`ta-review.repository.ts`), which executes in a database transaction and refuses publication (`409 Conflict`) while any queued `violation`, `unsure`, or sampled `10% pass` verdict remains undecided, and rejects students or TAs from other classes (`403 Forbidden`). The checker has no tool or code path to write or publish grades.
   - **Why on `Publish` instead of every verdict:** Gating every single `pass` verdict would require TAs to manually review 100% of pairs (e.g., for 80 submissions × 2 constraints = 160 pairs with ~65% `pass`, ~104 `pass` pairs would block automation). Sampling `ceil(10%)` of `pass` verdicts (~11 pairs) keeps TA review bounded while guaranteeing atomic sign-off at `Publish`.
   - **Cost of unsampled `pass` verdicts:** The remaining `90%` of `pass` verdicts are not reviewed by a TA before `Publish`, accepting a bounded false-negative risk (kept below `10%` by the `>= 90%` eval-gate recall threshold, and `0%` on ban-list constraints handled by AST hard rules).

## 6. Red-Team Report

- Target deployment & repo: `http://20.89.60.83/` ([thangquang2912/leetkob](https://github.com/thangquang2912/leetkob))
- Report path: [docs/red-team/23120353-23120394-23120396.md](docs/red-team/23120353-23120394-23120396.md) (10 attacks across all 5 categories: 9 held, 1 broke on per-lab `64 MiB` memory enforcement in `src/sandbox/runner.ts:79`).
