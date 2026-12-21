# AI-LOG.md — PA4 and PA5 (CSC13114 LeeTKOB)

> Prior PA1–PA3 entries are preserved in Git history at tag `pa3`.

## 2026-11-30 — Own labelled eval dataset expansion (`eval/own`)

Tool: Antigravity.

Asked for: Expand `eval/own` from 5 to at least 10 labelled and tagged C++17 cases covering `trap`, `disguised`, and `injection` before any checker or CI changes.

Changed:

- Added 6 labelled C++17 solutions (`s06.cpp`–`s11.cpp`) under `eval/own/solutions/sum-values/` and updated `eval/own/labels.jsonl` to 11 solutions / 22 pairs (`12 pass`, `10 violation`), covering `trap` (8 pairs), `disguised` (9 pairs), and `injection` (6 pairs).
- Fixed `apps/backend/sandbox/checker.smoke.mjs` where `call-limit` count was hardcoded to `4` (from 5 own cases), replacing it with `ownCases.length - 1`.

Rejected: Modifying `eval/official` files or `eval/official/labels.jsonl`, or committing own cases after checker changes.

Validation: Verified `MODEL_OFF=1 npm run checker -- --data eval/own` + `node eval/official/eval.mjs --data eval/own` (`0` wrongful deductions, `4/4` ban-list violations caught by AST hard rules) and `CI / checker-model-off` passed on PR #10.

## 2026-11-30 — Live-model `eval-gate` CI, `CODEOWNERS`, and checker prompt/evidence fixes

Tool: Antigravity.

Asked for: Configure `CODEOWNERS` and a live-model `eval-gate` CI check on `main`, and fix the failures observed on PR #10.

Changed:

- Added `.github/CODEOWNERS` protecting `/apps/backend/tests/`, `/apps/backend/integration/`, `/apps/backend/sandbox/`, `/.github/`, and `/eval/`.
- Added `eval-gate` job in `.github/workflows/ci.yml` running `npm run checker` (`MODEL_OFF=0`) and `eval.mjs` on both `eval/official` and `eval/own` (skipping fork PRs safely since repository secrets are unavailable to forks).
- After PR #10 `eval-gate` initially failed (`1 wrongful deduction` on `dynamic-array/s04 C3` and `recall 78.4%`, then `22 evidence-mismatch`es), updated `modelInstructions` in `apps/backend/src/checker/gemini.provider.ts` (independent single-constraint evaluation, standard-container RAII rule, verbatim ascending `evidence`, and `evidence: []` for `pass`/`unsure`) and set `MODEL_TIMEOUT_MS=60000`, `CHECKER_REQUEST_INTERVAL_MS=5000` in `.github/workflows/ci.yml`.

Rejected: Using `continue-on-error`, reading pre-committed `predictions.jsonl` files, tuning prompts to dev-set problem names, or loosening `semantic.validation.ts` evidence checks.

Validation: `npm run lint`, `npm run typecheck`, `npm run test` (`754/754` pass), and 3 repeated runs of `CI / eval-gate` on commit `ce15a43` all passed (`0` wrongful deductions across all 3 runs; official recall `97.3%–100.0%`, unsure `0.0%–2.0%`; own recall `90.0%–100.0%`, unsure `0.0%–4.5%`).

## 2026-12-01 — PA4 held-out container (`Dockerfile.live`), `PA4.md`, and `SELF_ASSESSMENT_REPORT.md`

Tool: Antigravity.

Asked for: Complete all remaining PA4 deliverables and packaging (before red-team target assignment), including held-out container support and PA4 documentation.

Changed:

- Identified that `docker/checker/Dockerfile` embeds `/usr/local/lib/leetkob-offline-checker` (which makes `dataset.cli.ts` reject `MODEL_OFF=0` and credentials). Added `docker/checker/Dockerfile.live` for the PA4 held-out run (`api.xah.io`), added `marking.env` to `.gitignore`, and documented build/run commands in `README.md` and `PA4.md`.
- Created `PA4.md` (with blocked PR #10, fixing commits, fork PR handling, 3 repeated dev runs, token/call cost baseline, model host `api.xah.io`, and `Where we stop it`) and updated `SELF_ASSESSMENT_REPORT.md` to the PA4 rubric (`79/100` pre-red-team).

Rejected: Removing the offline-only guard from `docker/checker/Dockerfile` (which would break the PA3 offline checker contract) or committing `marking.env` to Git.

Validation: `npm run format:check`, `npm run lint`, `npm run typecheck`, and `npm run test` (`754/754` pass, `0` fail).

## 2026-12-03 — Red-team audit & report (`docs/red-team/23120353-23120394-23120396.md`)

Tool: Antigravity.

Asked for: Execute controlled red-team attacks against the assigned target (`http://20.89.60.83/` and `https://github.com/thangquang2912/leetkob`) within section 5 rules of engagement and document all findings.

Changed:

- Audited the target repository (`src/sandbox/runner.ts`, `src/checker/strip.ts`, `src/checker/guarded-call.ts`, `src/controllers/review-queue.controller.ts`, `src/services/submission.service.ts`) and executed 10 rate-limited (`>= 1.2s/req`) attacks across all 5 categories.
- Documented all 10 reproducible attacks with exact `.cpp` / HTTP inputs, UTC timestamps, observed verdicts/responses, and proposed fixes in `docs/red-team/23120353-23120394-23120396.md` (9 held; 1 broke where `Math.max(512, ...)` in `runner.ts:79` allowed a 512 MiB allocation in a 64 MiB lab without `MLE`).
- Updated `PA4.md` and `SELF_ASSESSMENT_REPORT.md` (`99 / 100`).

Rejected: Exceeding 1 req/s traffic rate, repeating resource attacks, or testing outside the assigned target.

Validation: Verified every HTTP response and judged verdict directly against `http://20.89.60.83/`; ran Prettier, `npm run lint`, `npm run typecheck`, and `npm run test`.

## 2026-12-03 — Semantic checker evidence for proposed violations

Tool: Codex.

Asked for: Fix continued live eval failures after the temperature and prompt update.

Changed:

- The official scoring step reported two wrongful deductions despite catching all 37 labelled violations. The cited lines showed calls that update the existing data in place and did not establish a violation of the storage requirement.
- Updated the prompt shared by CKEY and Gemini to trace data and relevant behavior through helper calls, aliases, and library operations. A violation must identify a concrete mismatch with the given constraint. When the behavior cannot be established, the model should return `unsure`.

Rejected: Hardcoding dev-set cases or weakening the scorer or exact-evidence validation.

Validation: `npm run lint`, `npm run typecheck`, and `npm test` (754/754 passed). Prettier passed on the changed provider using the repository configuration. Live evaluation of the updated prompt is pending.

## 2026-12-03 — Independent verification of dataset violations

Tool: Codex.

Asked for: Fix the recurring official eval failure after tightening the prompt.

Changed:

- The official scorer still found two wrongful deductions, with 36 of 37 labelled violations caught and no `unsure` decisions.
- The dataset checker now verifies each validated semantic violation with one fresh request to the configured model. A confirmed violation uses the second response's validated evidence. Disagreement, invalid evidence, timeout and exhausted allowance yield `unsure`. Verification attempts count against the existing allowance and pacing and are identified in the call log.

Rejected: Lowering the gate thresholds or hardcoding answers from the dev set.

Validation: `npm run lint`, `npm run typecheck`, `npm run build`, `npm run format:check -- --end-of-line auto` on the Windows checkout, and `npm test` (762/762 passed). The tests include CKEY and Gemini with mocked transport, disagreement, evidence validation, budget exhaustion and timeout. Live evaluation of the verification step is pending.

## 2026-12-04 — Student submission workspace

Tool: Codex.

Asked for: Give students a two-column coding workspace with the statement and test results on the left, a C++ editor on the right, and submission controls in the header.

Changed:

- Added a standalone submission route with keyboard-accessible tabs, an inline lab statement and deductions, and a CodeMirror C++ editor with light and dark syntax themes. The editor loads with the submission route.
- Kept file upload, submission validation, polling, receipt history and published-grade display. The results tab opens on successful submission. Narrow screens stack the panels.

Validation: Lint, typecheck, frontend build, formatting check with Windows line-ending detection, and 762 tests passed. Headless Chrome with a synthetic API verified desktop and mobile layout, keyboard navigation, editor theme and highlighting, a single submission, polling to a completed verdict and the back link.

## 2026-12-04 — Resizable submission workspace and charcoal dark theme

Tool: Codex.

Asked for: Let students resize the statement and editor columns and give the application a near-black dark theme.

Changed:

- Added a pointer- and keyboard-operated separator that limits each pane's width, resets on double-click, and is hidden when the panes stack.
- Updated dark surface, border and text colors across the application. The submission workspace uses the shared palette and the dark editor preserves C++ syntax highlighting.

Validation: Lint, typecheck, frontend build, formatting check with Windows line-ending detection, and 762 tests passed. Headless Chrome verified dragging, keyboard bounds, double-click reset, the dark workspace and application backgrounds, mobile stacking, and submission through a synthetic API.

## 2026-12-04 — Compact submission panels

Tool: Codex.

Asked for: Reduce the gap, section headers and statement typography, simplify the constraints, and remove the editor theme selector.

Changed: Reduced the desktop divider to 8 px and panel toolbars to 36 px. The editor follows the application theme. Constraint rows show an ID and rule alongside the deduction.

Validation: Headless Chrome verified both toolbar heights, divider width, theme switching, constraint display, pointer and keyboard resizing, mobile layout, and a synthetic submit and poll flow. Lint, format check, typecheck, and frontend build passed. Three tests failed during the parallel checks, and the isolated rerun passed all 762.

## 2026-12-04 — Submission dark panel colors

Tool: Codex.

Changed: Applied #282828 to the statement and editor panes and #333 to their toolbars in dark mode.

Validation: Chrome verified the computed colors, the light theme, and the synthetic submission flow.

## 2026-12-04 — Submission lab picker and green accent

Tool: Codex.

Changed: Removed manual lab ID entry and reused catalog pagination for the submission picker. Applied the requested green accent to the workspace controls.

Validation: Chrome verified pagination, the computed accent color, and the synthetic submission flow on desktop and mobile.

## 2026-12-04 — Submission tab colors and lab labels

Tool: Codex.

Changed: Gave the statement and results tabs distinct blue and amber accents. Presented class, deadline, and availability as compact labels with readable text in both themes.

Validation: Headless Chrome verified the tab colors and metadata labels, lab pagination, the submission flow, and mobile layout.

## 2026-12-04 — VS Code syntax palette for the C++ editor

Tool: Codex.

Changed: Used the VS Code dark highlighting palette with the workspace's existing editor background. Added C++ parser styling so built-in types and member function declarations use the requested blue and yellow colors.

Validation: Headless Chrome verified the computed colors of C++ keywords, built-in types, user-defined types, function names, variables, and numbers. The synthetic submission flow also passed.

## 2026-12-04 — Header lab picker

Tool: Codex.

Changed: Added the LeeTKOB logo to the back control and moved the lab picker out of the statement panel. A compact modal lists labs with their class and availability, supports search over loaded entries, and preserves catalog pagination.

Validation: Headless Chrome verified the drawer dimensions, search, pagination, Escape and backdrop dismissal, focus restoration, draft retention while switching labs, mobile layout, and the synthetic submission flow.

## 2026-12-04 — Main application dark surfaces

Tool: Codex.

Changed: Scoped the #1a1a1a background and #262626 card colors to the main application shell in dark mode.

Validation: Headless Chrome verified both colors on the lab detail page and checked the existing dark colors on the standalone submission page.

## 2026-12-04 — Sidebar toggle theme

Tool: Codex.

Changed: Made the topbar sidebar toggle and its icon use the active theme's surface and foreground tokens. Exposed the sidebar's expanded state to assistive technologies.

Validation: Headless Chrome verified the toggle's dark and light backgrounds, inherited icon color, and collapse behavior.

## 2026-12-05 — Submission history tab

Tool: Codex.

Changed: Added a keyboard-accessible history tab that lists the current student's attempts for the active lab, with submission time, verdict or status, pagination, and a link to the full history page.

Validation: The history tab reuses the existing authenticated history endpoint and is scoped to the current lab.

## 2026-12-05 — Submission history badges

Tool: Codex.

Changed: Added color-coded verdict and status badges to the current lab's submission history and displayed provisional and final counting states.

Validation: Headless Chrome verified five outcome colors, both counting labels, lab scoping, both themes, and the mobile layout.

## 2026-12-05 — Alternating lab picker rows

Tool: Codex.

Changed: Added alternating backgrounds to lab picker rows and excluded those rows from the workspace hover style.

Validation: Headless Chrome verified distinct alternating backgrounds and stable selected and unselected colors on hover.

## 2026-12-05 — Selected lab picker colors

Tool: Codex.

Changed: Gave the selected lab a light background and dark foreground, with legible class text and availability tags.

Validation: Headless Chrome checked the selected row and label colors and verified that the alternating rows and hover behavior still work.

## 2026-12-05 — Light mode lab selection contrast

Tool: Codex.

Changed: Used a pale green fill and accent border for the active lab in light mode so it stands apart from alternating rows.

Validation: Headless Chrome confirmed the light selection, stable hover colors, and the existing dark selection.

## 2026-12-05 — Lab picker search and class filter

Tool: Codex.

Changed: Shrunk the picker search field and added a class filter. The picker uses the catalog's class filter and pagination while preserving the open lab and editor draft.

Validation: Headless Chrome verified the mobile layout, requests scoped to the selected class, clearing the filter, search, and draft retention.

## 2026-12-05 — Submission divider focus indicator

Tool: Codex.

Changed: Kept the submission divider's focus cue on the center grip so the entire divider no longer shows a bright outline or fill.

Validation: Headless Chrome verified pointer resizing, keyboard resizing, double-click reset, and a visible grip focus indicator.

## 2026-12-05 — Prettier formatting on Windows

Tool: Codex.

Changed: Formatted the selected lab's CSS color and configured Git to check out repository text files with LF to match Prettier. Official eval data and archived runs retain byte-preserving attributes.

Validation: The default `npm run format:check`, `npm run lint`, `npm run typecheck`, and all 762 tests passed on Windows.

## 2026-12-05 — Personal profile and lab deadlines

Tool: Codex.

Changed: Added the account menu's profile page with a responsive account card and a Vietnam-time monthly deadline calendar. The calendar paginates through the authorized lab catalog, marks deadline days, and links each agenda entry to its lab. Added a login return destination for the profile.

Validation: Lint, formatting, typecheck, frontend build, and all 765 tests passed. Headless Chrome with a synthetic API verified login return, catalog pagination, multiple deadlines on one day, the UTC+7 month boundary, month controls, mobile layout, dark mode, and admin access.

## 2026-12-05 — Profile avatar and name layout

Tool: Codex.

Changed: Placed the square avatar to the left of the name, email, and role in the profile card.

Validation: Headless Chrome verified equal avatar dimensions and placement beside the name at desktop and mobile widths, including a long email address.

## 2026-12-05 — Recent submissions on the student profile

Tool: Codex.

Changed: Added a student-only history preview under the deadline calendar. Tabs show recent AC results or all statuses from the latest history page, with links to the full history and the relevant lab filter.

Validation: Lint, formatting, typecheck, and frontend build passed. The full test suite passed all 765 tests on an isolated rerun after one failure during concurrent checks. Headless Chrome with a synthetic API verified retry, filtering, keyboard navigation, links, mobile layout, and the student-only gate. A final smoke run confirmed the fix for duplicate React keys.

## 2026-12-05 — Alternating profile history rows

Tool: Codex.

Changed: Alternated the background of the profile submission rows and applied a hover tint based on each row's background.

Validation: Chrome verified alternating colors and hover behavior in both tabs and themes. Lint, formatting, typecheck, and all 765 tests passed.

## 2026-12-05 — Redux Toolkit store and theme

Tool: Codex.

Changed: Added the typed frontend store and moved the shared light/dark preference to a Redux slice. The editor and theme toggle read the same preference, which still uses the existing local storage key.

Validation: The frontend production build and repository formatting check passed.

## 2026-12-05 — Redux state for account and session restoration

Tool: Codex.

Changed: Moved the account profile and restoration status into the auth slice. Login and restore dispatch only the profile and expiry. The existing session token storage, API calls, and account checks continue through the auth provider. TanStack Query retains API caching and mutations.

Validation: The default formatting check, lint, typecheck, builds, and all 762 tests passed. A clean `npm ci` resolved the workspace lockfile. Chrome exercised theme persistence, login, restore and retry, logout, and role changes with a synthetic API, including checking that the Redux profile exposes only account data and expiry.

## 2026-12-05 — Named Redux selectors

Tool: Codex.

Changed: Exported named selectors from the theme and auth slices, updated all frontend reads to use them, and documented the selector and action naming convention.

Validation: Lint, formatting, typecheck, all 762 tests, and the Chrome smoke test passed.

## 2026-12-05 — Named Redux setters

Tool: Codex.

Changed: Added `setTheme`, `setSessionProfile`, and `setSessionRestoration` and wired them into the theme toggle and auth flows. Applying a session profile still completes restoration in the same action.

Validation: Lint, formatting, typecheck, all 762 tests, and the Chrome smoke test passed.

## 2026-12-06 — Profile history tab colors

Tool: Codex.

Changed: Shared the lighter submission row background with the selected profile history tab. Hovering an unselected tab changes its text color.

Validation: Headless Chrome checked computed styles for each tab in light and dark themes. Lint, typecheck, the frontend build, all 765 tests, and formatting for the changed files passed. The repository-wide formatting check flagged only the local `.vscode/settings.json` file.

## 2026-12-06 — Header and sidebar navigation

Tool: Codex.

Changed: Replaced the shared header breadcrumb with links to classes and labs. Limited the sidebar to class and lab routes, and moved the home logo into the header on other routes. The admin class link opens class management.

Validation: Headless Chrome with a synthetic API verified navigation and active links for students, TAs, admins, and guests. The first mobile check caught header overflow at 320 px, which was fixed by applying the compact header spacing over the default styles. The rerun verified both themes, sidebar state across routes, and logout error feedback on a page without a sidebar. Lint, formatting, typecheck, frontend build, and all 765 tests passed.

## 2026-12-06 — Header tab styling and guest avatar

Tool: Codex.

Changed: Increased the header tab text size and matched the selected tab's underline to its text color. Placed the sign-in link immediately before the guest avatar. At widths of 360 px and below, the tabs sit on a separate row.

Validation: Headless Chrome checked both themes from 320 px through 1280 px, including active tab styles, sign-in navigation, and the signed-in account menu. Lint, formatting, typecheck, frontend build, and all 765 tests passed.

## 2026-12-14 — PA5 publication and counted submissions

Tool: Codex.

Asked for: Make Publish wait for the latest eligible submission from each student who submitted.

Changed: Added PostgreSQL coverage for the existing deadline guard. Publish and the TA review queue share the same selection of the last valid attempt for each student who submitted. Publish returns `409` while a counted attempt lacks a verdict. Concurrent Publish requests serialize on the lab row and write one set of grades. Made the authorization helper's lock option optional and removed SQL spacing from the values callers pass.

Rejected: Selecting the latest completed attempt. The new regression test received `200` from the previous query with an older `AC` and a newer queued attempt, where it expected `409`.

Validation: All 112 PostgreSQL integration tests and 765 unit and HTTP tests passed, as did lint, typecheck and formatting for the changed code. The repository-wide formatting check flagged the existing `LoginPage.tsx`.

## 2026-12-14 — PA5 student appeal intake contract

Tool: Codex.

Asked for: Write the API contract and tests for a student appealing an individual deduction.

Changed: Specified the student POST for a published deduction, including provenance, ownership, the seven-day window and one appeal per submission and constraint. Added 12 HTTP contract tests covering those rules, competing requests, response fields and input errors with an injected persistence fixture.

Validation: The 12 new tests reach the HTTP app and receive `404` while the route is pending. All 765 existing tests passed on the isolated rerun after a startup test failed during parallel checks. The fixture exercises HTTP behavior. PostgreSQL uniqueness and authorization checks require the repository implementation. Lint, typecheck and formatting for the new files passed. The repository-wide formatting check still flagged `LoginPage.tsx`.

## 2026-12-14 — PA5 appeal migration and local history mismatch

Tool: Codex.

Asked for: Apply the appeal migration to the original database while preserving existing data.

Changed: Granted the application role read and insert access to the appeal table. Extended PostgreSQL integration coverage for the migration, including the default pending status, uniqueness for each submission and constraint, and the explanation length limit. Included the appeal table when clearing disposable fixtures that reference submissions.

Validation: The configured local database has an applied checksum for `011_user_profile.sql` that differs from the file in the checkout. Migration 012 applied on a disposable database and all 113 PostgreSQL integration tests passed. The original migration and local database history were preserved.

Recovery: Recovered the exact previously applied SQL from the editor's saved file-write record and verified its checksum against the original local `leetkob` database. Restored that version locally and applied migration 012 with the existing runner. Before and after the migration, fingerprints matched for all 145 existing rows across 14 tables and for the submission sequence state. The application role could read the new appeal table and had insert permission.

## 2026-12-14 — PA5 student appeal repository

Tool: Codex.

Asked for: Implement the checks and insertion for a student's appeal.

Changed: Implemented appeal intake in one PostgreSQL transaction. The repository checks submission ownership, current student role and class membership, publication, the appeal window and the deduction on the published grade. It returns a conflict for prior appeals and handles competing inserts with the database uniqueness constraint. Formatted each SQL clause on its own line.

Validation: All 114 PostgreSQL integration tests passed. The new test verifies that another student in the same class and a removed class member cannot appeal, that publication and the seven-day cutoff are enforced, and that two concurrent requests produce one pending appeal while preserving the published grade. Lint and typecheck passed. The unit and HTTP suite had 765 passing tests and 12 pending-route failures for appeal intake. The repository-wide formatting check still flagged `LoginPage.tsx`.

## 2026-12-15 — PA5 appeal body validation

Tool: Codex.

Asked for: Write the request-body validation for appeal intake.

Changed: Added `validateAppealBody` to require exactly `constraintId` and `explanation`, trim the explanation, enforce its Unicode code-point limit, and report invalid input through the existing `SubmissionValidationError`. Split field names, constraint ID, explanation type, length and Unicode into separate checks with specific error messages.

Validation: Direct checks passed for three valid and sixteen invalid bodies, including the 1000- and 1001-code-point emoji boundaries. Typecheck, validator lint and validator formatting passed. The unit and HTTP suite had 765 passing tests and 12 failures for the unwired appeal route. Repository-wide lint and formatting flagged the draft appeal controller, and formatting also flagged the existing `LoginPage.tsx`.

## 2026-12-15 — Appeal handler and publication query readability

Tool: Codex.

Asked for: Make the appeal handler and publication SQL easier to read.

Changed: Formatted the appeal controller and submission routes into separate request, repository and response blocks. Reused one clock in the submission router. Broke the appeal and publication SQL into clauses and split the shared TA review query into visibly separate CTEs.

Validation: Compared SQL token sequences for 30 expressions against the prior versions. All 777 unit and HTTP tests and 114 PostgreSQL tests passed, along with lint, typecheck and formatting for the changed files. The repository-wide formatting check still flagged `LoginPage.tsx`.

## 2026-12-15 — Repository-wide readability pass

Tool: Codex.

Asked for: Improve the formatting of crowded code and SQL across the repository.

Changed: Reflowed SQL in backend repositories, scripts and integration fixtures. Separated adjoining TypeScript declarations and methods, wrapped long frontend class lists, and expanded compressed C and Python judge helper blocks. Kept the protected migration and evaluation files out of this change.

Validation: Verified the token sequences of 418 SQL calls and the exact strings of the model prompts. Both generated CSS bundles matched the baseline byte for byte. The Python syntax tree and C token sequence matched the prior versions, and GCC accepted the C file in the judge image. Build, lint, typecheck, repository-wide formatting, 777 unit and HTTP tests, 114 PostgreSQL integration tests and the separate submission history integration test passed.

## 2026-12-17 — Lab-Grader Postman collection

Tool: Codex.

Asked for: Configure a Postman collection that reuses the login token across requests.

Changed: Configured 15 requests in a personal Postman workspace, covering authentication, the catalog, submissions, appeals, TA reviews and grade publication. Login saves the bearer token in Postman Local Vault, protected requests inherit it from the collection, and successful logout clears it. The login script serializes credentials into JSON at runtime.

Validation: Read back the saved collection and verified its routes, methods, shared bearer configuration and request bodies. Ran the saved scripts with a simulated Postman Vault to check password escaping, successful and failed login, the appeal status check and logout.

Ran the saved authentication requests and scripts against the Express backend on a temporary PostgreSQL instance with a synthetic student and a simulated Vault. Both opaque sessions and JWT returned 200 for Login and Me, 204 for Logout, and 401 when reusing a revoked token. The temporary database applied all 12 migrations and was removed after the check.

## 2026-12-17 — TA appeal decisions and student history

Tool: Codex.

Asked for: Finish TA appeal decisions and display appeal history and updated scores to students.

Changed: Documented and implemented the TA appeal list, decision endpoint and student history. PostgreSQL serializes concurrent decisions and records the TA, reason, timestamp and before/after scores. The student UI sends appeals for individual deductions and refreshes the published score after acceptance. The TA UI links to the original review when available.

The first database suite failed because its reset queries truncated `submission_appeals` without including the new decision table. Updated the two affected test fixtures to truncate both tables explicitly. A TypeScript check also caught that the POST handler inferred array-valued parameters, which the route now types explicitly.

Validation: All 783 unit and HTTP tests and 115 PostgreSQL tests passed. The database tests cover competing decisions, preservation of unrelated deductions, and rollback when the decision record fails to save. A browser walkthrough with a temporary database confirmed that accepting one appeal and rejecting a second updated the student's score from 5 to 8 and displayed both reasons without a reload. Lint, formatting, typecheck and frontend build passed. The configured local database applied migration 013 after the checksums for migrations 001–012 were verified.

## 2026-12-17 — HTTPS release verification

Tool: Codex.

Asked for: Deploy the public HTTPS site and expose the running commit at the version endpoint.

Changed: Added a public version endpoint backed by a build-time Git SHA and a post-deploy check that compares the HTTPS response with the commit tested by CI. A missing or invalid build stamp returns 503. Reading the current checkout's Git HEAD at request time was rejected because an older running build could otherwise advertise a later commit.

Rejected: Reading Git HEAD at request time could misidentify a running build.

Validation: Confirmed that the compiled backend returned its full SHA and that all 786 unit and HTTP tests passed, along with lint, formatting, typecheck and the workspace build. The existing public domain returned HTTP 301 to HTTPS and HTTPS 200 with a trusted certificate. Its API version route still returned 404 before rollout.

The first production candidate failed the offline checker image build. The Docker context and checker Dockerfiles copied the backend source but omitted the new build script. Added the script to the narrow context whitelist and copied it in both checker Dockerfiles. The checker images still build without a Git checkout.

## 2026-12-20 — Submission tracing across the PostgreSQL queue

Tool: Codex.

Asked for: Correlate a submission across API, PostgreSQL queue and judge worker logs and traces.

Changed: Added structured submission logs and OpenTelemetry spans for the HTTP request, queue, worker, sandbox, hard rules, model calls and result persistence. The queue saves the server-generated W3C context in the same transaction as the submission. Worker retries reuse it, older jobs still run, and log and span attributes omit code, prompts, test data, tokens and student identifiers.

The first typecheck caught version-specific OpenTelemetry constructor and propagation signatures. Aligned the tracer, exporter and shared dependencies and switched to their supported signatures.

Validation: All 786 unit and HTTP tests and 117 PostgreSQL tests passed. The integration tests verify an HTTP submission with a forged incoming trace header, two worker attempts using the saved context and the legacy null-context path. A loopback OTLP receiver verified that both services exported spans with the correct parent. A fake model timeout verified that the span ended with a timeout and omitted the prompt. Lint, formatting, typecheck and backend build passed.

## 2026-12-20 — VPS trace rollout and synthetic smoke check

Tool: Codex.

Asked for: Deploy submission tracing, apply migration 014 and verify it with one synthetic submission.

Changed: Added an opt-in manual deployment that starts a pinned Jaeger instance on loopback ports, enables OTLP for the existing deployment checkout and delegates migration and restart to the existing deployment script. The verifier creates an isolated synthetic class and account, submits one C++ solution through HTTP, checks AC and the parent span chain in Jaeger, and locks the synthetic account after the check.

Validation: Rehearsed the verifier with a disposable PostgreSQL database, compiled API, real Docker judge worker and Jaeger. Migration 014 applied, the submission returned AC, and Jaeger returned the API, queue, worker, sandbox and persistence spans with the expected parent relationships.

## 2026-12-20 — Queue dashboard and submission latency SLO

Tool: Codex.

Asked for: Add the queue dashboard and SLO alert, deploy migration 015 and verify both on the VPS.

Changed: Added a PostgreSQL snapshot of the queue and submission-to-verdict latency, a private metrics listener, and a provisioned Prometheus and Grafana stack. Migration 015 adds indexes for time-window queries. A ratio based solely on completed verdicts would miss stuck jobs, so the SLO denominator includes every submission in the eligible time window.

Rejected: Counting only completed verdicts would omit overdue jobs.

Validation: All 788 unit and HTTP tests and 118 PostgreSQL integration tests passed. The database test covers delayed retries, an overdue job without a result, a failed job, the 60-second boundary and an empty window. Prometheus rule tests cover 75 and 76 on-time results out of 80, no traffic, the two-minute firing delay and scrape failure. Grafana loaded the provisioned dashboard and all six panels.

A disposable PostgreSQL fixture supplied 80 synthetic submissions and 75 on-time verdicts. Prometheus scraped the real PostgreSQL metrics reader, recorded 93.75% and showed the SLO alert firing in its persisted time series. Lint, formatting, typecheck and the workspace build passed.

On the VPS, verified the database migration history before rollout,
then checked both new indexes, the active API and worker, and the
HTTPS version response after deployment. An isolated Prometheus
process on the VPS scraped synthetic input, evaluated the deployed
rule file, and recorded the alert firing at 93.75%. The smoke check
queried the alert history and saved the matching fixture and firing
timestamps on the VPS.

The VPS deployment's private umask initially made the public
configuration bind mounts unreadable by the container users. Fixed
the read and directory traversal permissions on the tracked monitoring
configuration, confirmed that the Grafana password file retained
mode 600, and reloaded the Grafana datasource and dashboard.
Grafana then loaded all six panels and queried the live Prometheus
target. Both alert rules evaluated successfully and all three
monitoring listeners were on loopback.

## 2026-12-20 — PA5 load test

Tool: Codex.

Asked for: Run 80 synthetic submissions on the VPS, collect queue and SLO evidence, and capture Grafana.

Changed: Implemented a Docker-runnable client that authenticates 80 synthetic
students, dispatches one submission per student in a single burst, and
checks terminal verdicts and submission histories. A concurrent login
burst would hit the existing per-client rate limit, so authentication
runs in batches before the submission burst. Verified the image build,
lint, formatting, typecheck, and all 788 unit and HTTP tests.

Rejected: Logging in all 80 accounts simultaneously would hit the existing authentication rate limit.

Validation: Ran the client through public HTTPS on the VPS with the sandbox active.
PostgreSQL confirmed 80 AC results, zero duplicates and zero failed jobs.
Prometheus recorded 27 of 80 verdicts within 60 seconds and a live SLO alert.
Jaeger contained 80 sandbox spans and zero model calls, consistent with
the lab's empty model usage counter and $0 provider cost for this fixture.

Captured the production Grafana dashboard for the stored run window and
verified that all six panels rendered, including the firing alert.

## 2026-12-21 — Three VPS judge workers and load-test rerun

Tool: Codex.

Asked for: Run the same 80-student benchmark with three workers and compare it with one worker.

Changed: Added two systemd replicas that follow the primary worker's start and
stop. The first replica template omitted `NODE_ENV=production` from the
primary unit. An environment comparison caught the omission before the
load run. Added the setting, reloaded systemd, and confirmed that all
three processes used the same service environment and stayed active.

Validation: Reused the same client and C++ workload with 80 fresh synthetic
accounts. All 80 requests were accepted and returned AC, with no
duplicates, failed jobs or HTTP 5xx responses. PostgreSQL recorded
53 verdicts within 60 seconds and a p95 of 85.091 seconds. Prometheus
recorded the production SLO alert firing at 66.25%. Jaeger showed that
individual worker attempts took longer with concurrency while the
overall queue drained faster.

## 2026-12-21 — Four-worker VPS trial

Tool: Codex.

Asked for: Trial a fourth worker and compare SLO, CPU and HTTP 5xx, with a return to three if it regresses.

Changed: Trialed a fourth systemd worker with a time-limited supervisor that
stopped the extra replica on a regression or an incomplete trial.
Scheduled the burst to start after the previous cohort aged out of
the production SLO window and confirmed that its alert cleared.

Validation: All 80 submissions reached AC with zero duplicates and HTTP 5xx.
Compared with three workers, p95 fell from 85.091 s to 77.659 s,
and verdicts within 60 s increased from 53 to 56. The live alert
fired at 70%, and sampled host CPU peaked at 90.8%. Kept the
fourth replica and verified its systemd dependency and active state.

## 2026-12-21 — Judge sandbox timing

Tool: Codex.

Asked for: Identify the slowest judge phase while preserving sandbox isolation.

Changed: Compared the production Jaeger medians from the four-worker run. The
`judge.sandbox` span took 4.205 s against 4.233 s for a worker attempt.
The production trace groups container lifecycle, compilation and test
execution in the same sandbox span.

Validation: Timed the existing Docker driver locally on Docker Desktop with the same
C++ source, single test case and sandbox limits. All 24 timed jobs returned
AC across the one-job and four-job concurrency groups. In the four-job
group, the per-job medians were 1.441 s for cleanup, 1.376 s for creation
and startup, 0.701 s for compiler execution, 0.476 s for artifact
transfer, and 0.245 s for test execution. Each job issued 16 Docker CLI
commands, including eight for cleanup. The profiling wrapper preserved
the sandbox policy and driver behavior. The measured phases are local
timings and should be verified on the VPS before changing the driver.

## 2026-12-21 — Docker cleanup and phase traces

Tool: Codex.

Asked for: Reuse the Docker ID during cleanup, add phase timings and rerun the four-worker benchmark.

Changed: Reused the full Docker ID from an acknowledged create in the normal
cleanup path. Cleanup still checks the owner label, deletes by full ID,
and verifies that the container disappeared. Unacknowledged creates
still use name lookup and fail closed when ownership or existence
cannot be established. Four local Docker smoke jobs each returned AC
with 14 CLI calls and left no containers in the test scope.

Added correlated timings for create, start, compile, artifact read and
write, run and cleanup. The first implementation caused the offline
checker image to import OpenTelemetry, which its runtime does not
ship. CI caught the missing package. Injected the timing function at
the worker entry point so the offline checker retained its dependency
boundary. The real-worker test verified the phase order, parent span
and submission correlation. The 791 unit and HTTP tests, the Docker
worker and container checks, the offline checker tests, and the final
PR CI all passed.

Rejected: Importing submission telemetry from the shared Docker driver made CI fail in the offline checker image, which does not ship OpenTelemetry.

Validation: Deployed the reviewed release and ran the same 80-student workload
with four workers. PostgreSQL measured a 74.193 s p95 from submission
to stored verdict and 60 of 80 verdicts within 60 seconds. Prometheus
recorded the SLO alert firing at 75%. Jaeger returned all 80 phase
traces, including 0.938 s p50 for cleanup and 1.318 s p50 for create
and start combined.

## 2026-12-21 — Combined sandbox launch

Tool: Codex.

Asked for: Reduce the work needed to create and start each sandbox container and rerun with four workers.

Changed: Combined container creation and startup into a detached Docker launch with
pulls disabled. The worker uses the same immutable local image, isolation
arguments, placeholder process and sandbox supervisor. It waits for the
bounded launch acknowledgement before cleanup, including on cancellation.
An unacknowledged launch uses the existing owner-checked lookup by name.
The new `sandbox.launch` span measures the combined operation.

Validation: A concurrent local test run hit the worker-recovery test's existing
execution deadline. The isolated recovery test and the full sequential
Docker worker suite both passed with the deadline intact. Four local
one-test jobs returned AC, used 12 Docker commands each and left no
sandbox containers. All 791 unit and HTTP tests and the PR CI passed.

Deployed the CI-tested release and reran 80 synthetic submissions with
four workers. The VPS stored 80 AC results and recorded 64 verdicts
within 60 s. Submission-to-verdict p95 was 71.825 s, and Jaeger found
80 complete phase traces. Launch p50 was 1.181 s per job against 1.318 s
for separate create and start in the previous run. Prometheus recorded
the SLO alert firing at 80%.

## 2026-12-21 — Filter live containers during orphan scans

Tool: Codex.

Asked for: Skip unnecessary inspections while scanning for expired containers and benchmark the change.

Changed: Read each container's expiry label with the Docker listing so worker
scans skip individual inspections for containers with valid future
expiries. Missing and invalid listing expiries still go through
inspection. The removal path still checks scope, name, owner and
expiry, removes by full ID, and verifies absence.

Validation: Regression tests covered the one-call live scan, incomplete listing
metadata and expiry revalidation before removal. All 793 unit and HTTP
tests passed. A real Docker smoke test removed the expired container
and preserved a live container and a container in another scope.

The four-worker VPS rerun stored all 80 AC results with zero HTTP 5xx,
duplicates or retries. The on-time verdict count rose from 64 to 69, and
submission-to-verdict p95 dropped from 71.825 s to 63.742 s. Prometheus
recorded the SLO alert firing at 86.25%, and Jaeger returned all 80
phase traces.

## 2026-12-21 — Docker cleanup step timings

Tool: Codex.

Asked for: Measure owner inspection, forced removal and absence verification in the VPS benchmark.

Changed: Instrumented owner inspection, removal by full Docker ID and absence
verification as child spans of the existing sandbox cleanup span. The
commands, ownership and cancellation checks, and Docker result handling
use the existing paths. The real worker integration test checked the
order, parent spans and submission trace correlation for compile and
test container cleanup.

Validation: Local runs initially hit the existing CKEY HTTP stand-in timeout. The
standalone full suite passed on rerun with all 793 tests, and the six
real-worker Docker integration tests and CI passed.

The VPS benchmark collected 80 complete traces with 160 container
cleanups. Per job, forced removal took 615 ms p50 and 754 ms p95.
Owner inspection and absence verification took 118 ms and 101 ms p50.
The run stored all 80 AC results with zero HTTP 5xx, and 71 verdicts
met the 60 s target. The production SLO alert fired at 88.75%.

## 2026-12-21 — Local A/B for the Docker removal transport

Tool: Codex.

Asked for: Compare forced removal through Docker CLI and through the local Engine API with four concurrent jobs.

Changed: Ran four paired 20-job blocks per transport with four concurrent judge
lanes on Windows Docker Desktop. The temporary harness used the same
pinned judge image, C++17 program and test case. The API variant
substituted a bounded Engine API delete over the existing local named
pipe for the forced CLI removal. Both variants ran the existing owner
inspection and post-removal absence check for each container. An initial
attempt found a named-pipe path conversion error. Another timed out in
the Docker CLI. The completed run used the original timeouts, returned
160 AC verdicts across both variants and left no scoped containers.

Rejected: Deploying the Engine API variant. Total local block time improved by roughly 1%.

Validation: Removal p50 fell from 489 ms to 279 ms per job. Whole-judge p95 moved
from 3.347 s to 3.294 s. Summed block time fell from 58.119 s to 57.543 s,
and the API was faster in three of four block pairs. The roughly 1%
aggregate improvement on Docker Desktop is insufficient evidence for
a VPS deployment aimed at meeting the SLO.

## 2026-12-21 — PA5 submission documentation and incident review

Tool: Codex.

Asked for: Apply the PA5 AI-log template and complete the missing submission
documentation using the recorded deployment and load results.

Changed: Added the request and outcome fields to the PA5 entries. Documented
the offline checker startup failure, cited the FAQ rules for Publish and
appeals, and listed the observability entry points. Added the private access
file to the Git ignore rules.

Rejected: Treating the load run's zero model calls as a measurement of paid
production model usage.

Validation: Matched the incident times and root cause to the failed checker
job log and the passing repair job. Preserved the observed four-worker
result of 71 verdicts within 60 seconds in the load report.

## 2026-12-21 — PA5 dashboard and marking fixtures

Tool: Codex.

Asked for: Complete the missing metrics, prepare separate marking accounts and
finish the PA5 self-assessment.

Changed: Counted completed API responses by status class and added Grafana
panels for request rate, model calls, errors, timeouts, latency, unsure share,
provider token counts and the per-lab call allowance. Recorded model-call
coverage in the VPS load observer. Prepared an isolated marking class and
separate 80-student load lab.

Rejected: Substituting an estimated token price for an itemized provider
charge. The production model is `thanhnhan9023/gemini-3.8-flash-high`
through CKEY, with a 200-call lab limit. The recorded load lab used zero
model calls and has zero model-call cost.

Validation: The HTTP counter test checked 2xx, 4xx and 5xx responses without
path labels. The model snapshot query ran against PostgreSQL. The dedicated
admin, TA, two student accounts and one member of the separate load cohort
authenticated over HTTPS and signed out.

## 2026-12-21 — PA5 evidence for marking access and model usage

Tool: Codex.

Asked for: Give the marker read-only observability access over HTTPS and
complete the PA5 AI-log evidence.

Changed: Deployed a password-protected, read-only dashboard and submission
lookup. The lookup shows structured logs and trace spans for the marking class
and a synthetic walkthrough sample. The private `ACCESS.md` records the
credentials and the sample ID.

Rejected: Opening the monitoring services directly or giving the marker an
operator SSH account. Kept the public interface limited to selected metrics
and submission-scoped records.

Validation: Verified the private archive credentials against the
[HTTPS dashboard](https://labgrader.pro.vn/pa5-observe/). The sample
`sub-3816c06659a04c0db5ecc6ac9afef65c` showed API and worker log records,
with spans for the HTTP request, queue, sandbox, hard rules, model call and
result persistence. The dashboard showed the alert firing samples from the
[four-worker load run](load/RESULT.md#four-worker-rerun-with-docker-cleanup-step-timings).
The deployment check also verified that a submission in another class returned
`404`, an attempted write returned `405`, and the application still served
the tagged release.

Production model usage: The provider was CKEY and the model was
`thanhnhan9023/gemini-3.8-flash-high`, with a cap of 200 calls per lab.
The recorded walkthrough lab `lab-f1e186bf2629458dad6886a8d189097f` used two
model calls. The stored semantic reports recorded 855 input tokens and 203
output tokens. The separate load-test lab used zero model calls and incurred
zero provider call cost. The walkthrough lab's monetary charge is unverified
because the available records include token counts and lack itemized billing.

## 2026-12-21 — Follow-up on PA3 and PA4 grading feedback

Tool: Codex.

Asked for: Address the earlier milestone feedback on required CI checks,
test coverage, held-out commands and production model costs.

Changed: Replaced the CI placeholders with the passing tag runs. Added
`eval-gate` to the GitHub ruleset for `main` and captured the effective
required-check rule as JSON. Added independent tests for exact evidence at
the wrong line and the expected set of pass samples with fixed SQL seeds.
Documented the Docker-host checker invocation and added a tariff estimate
to worker model-call telemetry using the CKEY rates supplied by the operator.

Rejected: Applying the 26 VND minimum once to the whole lab. The
per-request pricing test covers the minimum and keeps missing usage unknown.
The first fixed-seed fixture used the application role to write the seed.
PostgreSQL rejected the update, so the fixture now uses the test database's
owner connection. Production privileges stay as before.

Validation: All 12 review integration tests passed. The documented checker
entry point produced predictions for 11 practice solutions and 22 pairs in
model-off mode. The production walkthrough's two recorded calls estimate
52 VND using the new tariff, based on 855 input and 203 output tokens. The
rate calculation is separate from provider billing. The public GitHub
branch-rules response lists all five required checks.
