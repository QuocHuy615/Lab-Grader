# LeeTKOB PA3 — cross-chat handoff

Snapshot: 2026-11-24, Asia/Saigon. Workspace: `D:\WebAdvance\Lab-Grader`.
This file preserves context for a new chat. Read the original requirements and
inspect current Git/code before acting; later changes take precedence over this
snapshot. Do not claim PA3 is complete based on this document.

## Read first

1. [AGENTS.md](AGENTS.md) and [PERMISSIONS.md](PERMISSIONS.md).
2. [Class brief](specs/Spec.pdf), especially sections 3–7.
3. [PA3 rubric](specs/PA%233.pdf), all criteria and marking procedures.
4. [Full product-owner FAQ](specs/FAQ.md). Brief wins if there is a conflict.
5. [README](README.md), [AI-LOG](AI-LOG.md), [database guide](docs/database.md)
   and applicable [contracts](docs/contract/).

The actual files are `specs/Spec.pdf`, `specs/PA#3.pdf`, `specs/FAQ.md`, not a
`specs/PA#3/` directory. `specs/` is Git-ignored but exists in this local workspace.
Do not invent missing official data or rely on the handoff instead of reading.
Architecture docs contain some older scaffold descriptions; inspect code too.

## User preferences and working rules

- Communicate in Vietnamese, explain the next concrete step, and implement when
  requested. Keep frontend/backend separate and backend organized by modules.
- Node.js 22, TypeScript, Express 5, Node test runner. Root npm workspaces and
  one lockfile. Check peer ranges before dependency upgrades.
- Commit small completed parts with relevant tests as work progresses, including
  contract/tests, validation/types, repository and wiring. Do not reconstruct
  historical commits to pretend tests came first. Remind user about commits/tags.
- No `codex` branch names. User preferred branching from main; current work is
  already on `feature/pa3-foundation`. Do not switch/reset the dirty checkout.
- Latest steering on 2026-11-24: diagnose/fix code and give manual rerun commands.
  The user will run further live evals. Do not start more generateContent calls
  without new authorization; fake providers, unit and model-off checks are fine.
- Do not push, change repository visibility, publish, or create submission tags
  without the user's instruction. Follow PERMISSIONS and prior authorization.
- No evidence screenshots/images unless requested. Headless browser assertions
  without screenshots were used for UI validation. No per-module README files.
- AI-LOG is for technical work/corrections/validation. Tool field is exactly
  `Tool: Codex.`. No commit narratives/hashes, conversational Q&A, key checks or
  ad hoc live-model smoke-call entries. Record real failures honestly.
- Never expose secrets, weaken tests/eval labels or fabricate evidence. No live
  model calls in unit tests. Keep keys and database credentials out of sandbox.
- Preserve unrelated edits. At snapshot HomePage.tsx has an unstaged user edit;
  inspect `git status` again. Other edits/commits have occurred concurrently.

## PA3 obligations that must be audited

Deadline: **2026-11-25 22:00**. Team checkpoint, 100 points, 7% of the course.

| Rubric criterion                       | Points |
| -------------------------------------- | -----: |
| End-to-end flow on public deployment   |     15 |
| Separate queue/worker and sandbox      |     20 |
| Hard rules first                       |     15 |
| Real model judges semantic constraints |     20 |
| Limits and TA review queue             |     10 |
| Checker command and first eval         |     10 |
| Tests first, one part per commit       |      5 |
| AI-LOG                                 |      5 |

Required pipeline: TA creates a lab with statement/tests/constraints/deductions
in their class → student submits → durable queue → separate worker compiles and
judges in sandbox → AC through syntax-aware hard rules first, then semantic
model checks → schema/exact-evidence/timeout/cost limits → TA queue/human gate.
No model/hard-rule proposal may become a student deduction without TA review.

Nine sandbox minimums, each with an attack submission in CI on the submission
tag: no network; CPU time; wall-clock kill of container; memory including swap
(test reads allocated memory back); process count; output size; non-root; no host
mounts/Docker socket; no secrets, including compiler-visible files/environment.
Compilation also happens inside the sandbox. Queue must survive worker stop and
restart and store one effective result, with tests/evidence as rubric requires.

Checker: one CLI takes a dataset folder and writes per-(solution,constraint)
JSONL predictions, plus a Dockerfile. `MODEL_OFF=1` must make no network calls,
run hard rules and emit unsure for semantic constraints. Must work from problem
statement/constraints, without per-problem hand configuration or reading labels
to make predictions. Keep official dataset/eval byte-for-byte unchanged; at least
five own labelled/tagged cases separately, including a trap and an injection.
Commit a real-model dev-set prediction run and rescoring report; report metrics
honestly. PA3 has no eval pass threshold; PA4 applies brief thresholds.

Public deployment must remain reachable until PA4 marks are released. PA3.md at
root must include URL, test accounts (admin, two TAs in different classes, two
students in first TA's class), tag CI run, checker/build/model-off commands,
committed dev-run paths/reports and a <=5 minute deployed-flow recording link.
Use only synthetic public accounts and control spending. Repository public;
submitted commit tagged `pa3` and tag pushed when user authorizes release.

Submission: repository zip including .git, PA3.md, AI-LOG.md and
SELF_ASSESSMENT_REPORT.md; ascending student IDs, filename
`<ID1>-<ID2>-<ID3>_<self-assessed total>.zip`. One member submits from student email.
Late penalties: under 2h -20%; 2–24h -50%; beyond 24h rejected. Read full rubric
for evidence and honesty adjustment; do not invent team members or marks.
Exclude local secrets/credentials from packaging.

## FAQ invariants — read full FAQ for exact rules

- Admin creates classes/assigns TAs. TA creates labs only in assigned classes.
  Students join by invitation or TA enrollment; at least one approach required.
  Current DB membership/role, never client claims, controls access.
- Students see only their own classes/labs and submissions. From opening they
  must see statement, constraints and declared deduction amounts, with the
  notice about stripped code, hard/model review and the TA's final authority.
- Unlimited resubmission before deadline. Last valid received submission before
  deadline counts, not last job to finish. Opening inclusive, deadline exclusive.
  Each attempt shows overall/per-test verdicts; never private test input/output.
- Test verdicts AC/WA/TLE/MLE/RE/CE may reach the student immediately. Constraint
  proposals stay private before publishing. Do not confuse these two boundaries.
- Review queue includes every violation/unsure and ceil(10%) random pass pairs.
  TA may inspect all relevant pairs, review evidence and make explicit decisions.
- Schema failures/timeouts/budget exhaustion fail to unsure rather than an
  invented pass/deduction. Evidence must match original submitted source.
- No adding constraints/increasing deductions after opening; follow FAQ's exact
  edit/history rules. Deduct once per constraint, score floor and non-AC/manual
  grading follow FAQ. Do not invent policies from this shortened summary.
- Publish lab once only after deadline and all required reviews resolved.
  Later grade changes require reasons/audit; appeals follow FAQ timing/rules.
  Distinguish full-semester scope from what PA3 rubric requires now.

## Implemented baseline (verify latest code)

- Admin TA assignment: /admin/classes lists all existing classes; class details
  show paginated assigned TAs and assign an existing TA account by email.
  Separate /admin/classes APIs recheck the current admin role, lock admin/target
  roles through commit and handle duplicates/concurrency without changing roles.
  No migration; creating classes/accounts remains separate. Added 42 HTTP cases,
  13 disposable-PostgreSQL cases and an optional screenshot-free Chrome UI smoke.
  Last local checks: 736 unit/HTTP tests, 110 PostgreSQL tests, lint/format,
  typechecks and both builds passed. Concurrent frontend/log edits were preserved
  outside these feature commits. Restart the existing backend to load the router.
- Real PostgreSQL auth, opaque one-hour hashed server sessions. Frontend stores
  token+original expiry in per-tab sessionStorage and calls /auth/me on reload;
  never restores roles from cached identity. Retry UI for network errors/timeouts;
  expiry/revocation/logout clear credentials.
- Idempotent seed: 5 synthetic accounts, 3 classes. TA1 in class-pa3-a and
  class-pa3-c; TA2 in class-pa3-b; student1/student2 in class-pa3-a. Existing
  passwords/owners preserved. Local seed already applied.
- TA lab creation with constraints/private tests in one DB transaction.
- Real class/lab catalogs, class details, lab statement/constraint pages,
  role-based lists, pagination, TA own-created filter, /labs/new creation form,
  student submit links with labId. Future labs hidden from students.
- TA class roster + add existing student by email, paginated GET and idempotent
  POST /classes/:classId/students. Current DB role/member checks and transaction
  locks, concurrent duplicates safe. No roster exposed to students.
- Submission transaction saves original source+job. Lease/retry/recovery worker,
  separate CLI, actual Docker sandbox, attacks and CI scripts exist.
- Hard rules and Gemini semantic adapter with stripping, bounded model calls,
  schema/evidence validation and private persisted reports.
- Real TA review queue/detail/decision APIs, audit/version checks and pass
  sampling. Review UI was subsequently restructured in newer commits; inspect.
- Student safe completed-result projection and serial cancellable polling every
  two seconds. No POST auto-retry. Receipt auto-scroll/focus once per changed ID,
  explicit result button. Newer commits add student tracking and TA lab picker.

Relevant backend modules: auth, catalog, classes, labs, submissions, reviews;
worker/, checker/, judge/ are separate. Frontend under apps/frontend/src/features.
Contracts in docs/contract include auth, catalog, class-students, create-lab,
submissions, worker, sandbox, hard-rules, semantic-checker, ta-review and PA2
review-queue. Preserve PA2 contract behavior.

## Still missing or requiring confirmation

- At snapshot PA3.md is absent; SELF_ASSESSMENT_REPORT.md is an unassessed PA3
  template. Do not reuse previous PA scores/evidence as PA3 completion.
- Update later on 2026-11-24: user cloned the official dataset at
  `D:\WebAdvance\awad-leetkob-eval` (552c811). All 128 Git blobs are vendored
  byte-for-byte in eval/official; rubric scorer/label hashes match. There are
  47 solutions and 102 pairs. Do not format/edit official data. Dataset reader,
  runner, CLI and model-off Dockerfile now exist, with unit tests and five own
  labelled cases in eval/own. Docker data has now moved to
  `D:\Docker\data\DockerDesktopWSL`; Engine and the existing healthy PostgreSQL
  container are available. Rebuilt images, all 15 real AST cases, four comment
  preparation cases and both checker smoke tests passed. Fixed canonical type
  aliases and an empty offline-image marker without changing labels/assertions.
  The model-off run is in eval/runs/model-off-2026-11-24: 102 pairs, 0 wrongful,
  15/37 caught (40.54%), 47/102 unsure (46.08%), no missing pairs or provider calls.
  All 55 ban pairs match; semantic pairs stay unsure. Scorer exit 1 is recorded,
  not bypassed. Update later on 2026-11-24: worker and checker now support
  MODEL_PROVIDER=ckey with CKEY_API_KEY/CKEY_MODEL through the fixed HTTPS
  https://api.xah.io/v1/chat/completions endpoint (Bearer auth). The local ignored
  .env is configured for dungcsnd113/gemini-flash-3.8 and a 30-second timeout.
  Raw JSON/schema/evidence checks remain strict. Safe CLI transport diagnostics
  distinguish allowlisted network codes from HTTP statuses without provider bodies.
  The user ran the official evaluation successfully. Artifacts are archived in
  eval/runs/ckey-2026-11-24: 47 solutions, 102 pairs, 0 wrongful deductions,
  36/37 caught (97.30%), 1/102 unsure (0.98%), 0 missing, scorer PASS (exit 0).
  There are 47 attempted semantic calls: 46 validated decisions/provider IDs
  and one timeout at sort-merge/s06 C2 (approximately 30 seconds). Unknown usage
  for that timeout remains unknown. Actual CKEY cost is unknown; Google Free-tier
  rates do not apply to this intermediary. The own-case run is separately saved
  in eval/runs/ckey-own-2026-11-24: 10 pairs, 0 wrongful, 100% recall, 0 unsure.
  Original artifacts are byte-preserved with hashes and have been independently
  rescored without model calls. Earlier failed Google artifacts and the failed
  local CKEY run were removed from active result folders at the user's request.
  Automatic review blocked recursive deletion, so these runs remain in ignored
  .backups/failed-eval-2026-11-24 and earlier Git history. The model-off baseline
  and passing runs remain. These evaluations do not establish full PA3 completion.
  Last implementation checks: lint/format/typecheck/backend build and 693 tests
  passed; the mocked CKEY CLI rejection check passed with real Docker. A prior
  combined Docker run had an offline hard-rule failure; its isolated rerun passed.
  No live model was called during this archiving/cleanup task. Do not reset Docker
  or delete unrelated data. The user requested no AI-LOG entry for this work.
- Public deployment not verified from this chat. User rented Linux VPS (Ubuntu
  24.04, 4 vCPU, ~4GB RAM, 30GB disk), configured deploy/SSH and Docker earlier.
  No verified URL/IP available here. Do not claim local Docker is public hosting.
- Publication/student final deductions/appeals were not implemented in this
  baseline. Audit latest commits and rubric requirements before prioritizing.
- Confirm CI/tag evidence, real-model call evidence/cost limits, official eval
  integrity, recording, public accounts/availability and submission packaging.
- Latest general UI changes include Tailwind/Shadcn and redesigned review views;
  previous passing checks are historical, not evidence for these later changes.

## Immediate unfinished request: auto-start worker locally

User asked whether worker can start automatically. Proposed `npm run dev:all`
to launch frontend+backend+worker and stop them together on Ctrl+C. Existing
`npm run dev` should retain its backend-only meaning. On VPS use an appropriate
service manager/restart policy; no systemd/Compose application service was added.

Update later on 2026-11-24: `npm run dev:all` now uses installed concurrently
10.0.7 to start dev:backend, dev:frontend and worker:dev with named output and
--kill-others. `dev` remains backend-only. README documents prerequisites and
stopping separately running processes first. An isolated Windows smoke used the
exact npm script with three stub aliases and child processes: normal exit,
failure and the installed CLI's SIGINT handler all stopped the six stub processes.
This did not test a physical console Ctrl+C or start real application services.
On Windows, tree-kill uses taskkill /T /F, so graceful worker/container cleanup
is not guaranteed; lease recovery and scoped expiry cleanup still apply.
Lint, format:check, typecheck, all 616 unit/HTTP tests and both builds passed on
this continuation. DB/Docker suites were not rerun for this launcher-only change.
The original interrupted npm install had finished successfully.
Do not run npm audit fix or unrelated dependency upgrades automatically.

Keep existing local servers/worker intact when validating a combined launcher;
avoid port conflicts or duplicate real worker instances. The local worker was
started after diagnosing four queued/zero-attempt jobs. All four reached test AC;
newest student HTTP read returned AC with five tests. Worker PID 12516 was present
at snapshot; PIDs are transient, recheck. It uses configured model settings; never
print keys or .env contents and never silently change MODEL_OFF.

## Validation and safe continuation

Last completed enrollment/receipt work passed 616 unit/HTTP tests and 97 real
PostgreSQL integration tests. Lint/typecheck/build passed then. Subsequent UI
commits have not been fully revalidated in this chat; run required checks again:

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:db
```

Real Docker worker suite previously passed six cases; run appropriate suites when
worker/sandbox changes. Docker Desktop/local DB required for DB/Docker tests;
they create randomly named disposable databases and verify local hosts.
An existing Gemini HTTP stand-in test once hit its short timeout during parallel
build/testing; unchanged isolated full rerun passed. Do not weaken it to go green.

Headless UI checks used Chrome and Playwright installed only in OS temp, no
screenshots, with synthetic responses or disposable DBs. Temporary scripts are
not authoritative CI evidence. No new test should call live model APIs.

Secret locations (never print/commit/package): .env, .env.database,
.secrets/test-accounts.json. Local verification sessions were revoked. The
`specs/` ignore rule means local specs will not automatically appear in remote
checkouts; account for that when moving to a different machine.
