# PA5 deployment

## Public site and version

- Public site https://labgrader.pro.vn/
- Release check https://labgrader.pro.vn/api/version

The production proxy strips `/api` before forwarding requests to the backend.
The backend records the full Git commit at build time. The version response
identifies the running release and has `Cache-Control: no-store`.
The first PA5 candidate at `0eeb165` was verified over HTTPS in
[CI run #59](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50625080360).
Check the public SHA again against the final tag when submitting.

## Deploy

1. Bring the reviewed release into `main`. Open the repository's **Actions → CI**
   workflow and choose **Run workflow → main**.
2. The workflow runs the checks, then invokes the existing VPS deploy script with
   the tested SHA. Its final step checks the HTTPS version response against that
   same SHA.
3. Open the public site, verify a marking account can sign in, and confirm the
   submission worker handles a synthetic test submission. At submission time,
   compare the public commit with `git rev-parse 'pa5^{commit}'`.

Production uses the existing GitHub Actions `production` environment and its
VPS SSH secrets. Backend and worker settings belong in the deployment's ignored
`.env` and `.env.database`, and PostgreSQL passwords in its ignored
`.secrets/`. The frontend uses the same-origin `/api` proxy. The local
configuration is documented in the [README](README.md#prerequisites--setup).

The VPS uses four judge workers. The primary is `leetkob-worker.service`.
Its drop-ins start replicas `@2`, `@3` and `@4` when the primary starts.
The replica template uses `PartOf` so the existing deploy command also
stops the replicas when it stops the primary. See the
[worker setup and rollback](docs/observability.md#worker-replicas-on-the-vps).

## Roll back

Record the last confirmed working SHA before deploying. If the release fails,
revert the application changes in a PR to `main`, retaining migration files
already applied to the database. After merging the revert, run the same CI
workflow on `main`. Check HTTPS, the commit of the rollback build and a
synthetic submission before calling the rollback complete. Restoring a database
backup is a separate recovery operation.

## Publishing and appeals

- **FAQ-02 and FAQ-08** govern submission status and published feedback.
  The student page polls while judging is pending. Constraint evidence and
  deductions become visible after Publish.
- **FAQ-09 through FAQ-12** govern unresolved reviews, sampled pass decisions,
  scoring, and publication. Publish applies to the whole lab, after the
  deadline and after the required decisions are complete. A repeated Publish
  request has no further effect.
- **FAQ-13 and FAQ-14** govern appeals. A student can appeal each published
  deduction on their own counted submission once, within seven days. A TA
  accepts or rejects it with a reason. The decision record keeps the actor,
  time and scores. Acceptance removes the deduction and updates the grade.
  A final appeal stays closed. TA score corrections are covered by FAQ-12.

The [student appeal contract](docs/contract/submission-appeals.md) specifies
`409` before publication and `404` for another student's submission. The
[TA decision contract](docs/contract/appeal-decisions.md) describes validation
and audit history. To demonstrate both decisions under FAQ-14, use two
eligible deductions or separate submissions.

## Submission logs and traces

See [submission observability](docs/observability.md) for the log fields,
queue trace context and OTLP export setup.
On the deployment host, the private tools are the
[Grafana queue dashboard](http://127.0.0.1:3001/d/leetkob-queue-slo),
[Prometheus alerts](http://127.0.0.1:9090/alerts) and
[Jaeger trace search](http://127.0.0.1:16686/jaeger/search).
Access for markers belongs in the private `ACCESS.md` submitted with the zip.

## Queue dashboard and SLO

The Grafana dashboard shows queued jobs, oldest waiting job age, p50 and
p95 time to verdict, SLO compliance, and when the Prometheus alert fired.
At least 95% of accepted submissions should receive a stored verdict
within 60 seconds. `SubmissionResultLatencySLOBreach` fires after two
continuous minutes below that target. See the
[setup and verification steps](docs/observability.md#queue-dashboard-and-slo)
for the private dashboard and alert history.

In a local rehearsal on 20 December 2026, the fixture log recorded 80
synthetic submissions at 13:46:42 UTC. Prometheus saw five queued jobs and
75 verdicts within 60 seconds (93.75%). The SLO alert became pending at
13:48:36 UTC, and the queried alert history showed it firing at 13:50:41
UTC. The fixture used a disposable database.

The VPS served release `22b3674f5a243b8d7fa94b3e9828782d43993d7d` over
HTTPS on 20 December 2026. Migration `015_queue_metrics.sql` was
recorded at 13:59:44 UTC and both metrics indexes were confirmed. An
isolated Prometheus rehearsal on the VPS used the deployed rule file
with 75 of 80 verdicts within the target. The alert was observed firing
at 14:01:49 UTC, with a firing sample of 1 in the rehearsal's alert
history. The rehearsal used synthetic metrics and left the live queue
and production alert history untouched.

At 14:17:00 UTC, Grafana loaded all six panels and read the live
queue metric from Prometheus. The scrape target was up, both alert
rules evaluated successfully, and the baseline was zero queued jobs
with an oldest waiting age of zero seconds. The metrics listener,
Prometheus, and Grafana were all verified on loopback.

## Load test

Prepare a fresh, open synthetic lab with one case that expects `42` followed
by a newline. The script signs in as 80 different students and sends one C++17
submission per student to that lab in a single burst.

Place `BASE_URL`, `LOAD_LAB_ID`, and `LOAD_ACCOUNTS_JSON` in a private
Docker env file. Use the API base `https://labgrader.pro.vn/api/` and a
single-line JSON array of 80 distinct objects with `email` and `password`.
Use fresh accounts for each counted run so the history check can identify
duplicate submissions. Supply the file at runtime.

```sh
docker build -t leetkob-pa5-load ./load
docker run --rm --env-file .secrets/pa5-load.env leetkob-pa5-load
```

On the VPS, an operator can create an isolated fixture and run the same
client with the checkout's Node.js 22. Use a fresh private path for each
fixture and keep it on the host.

```sh
umask 077
node --import tsx load/seed.mjs create .secrets/pa5-load-fixture.json
BASE_URL=https://labgrader.pro.vn/api/ \
  LOAD_ACCOUNTS_FILE=.secrets/pa5-load-fixture.json node load/run.mjs
node --import tsx load/seed.mjs lock .secrets/pa5-load-fixture.json
```

See [load/RESULT.md](load/RESULT.md) for the measured VPS run, the queue
and latency data, and the SLO alert timeline.
The four-worker timing run stored all 80 AC verdicts in 71.699 seconds.
Of those, 71 arrived within the 60-second target. The alert fired at 88.75%.
The grader's private zip supplies a separate open lab and 80 accounts.
The container runs with only that environment file and network access.
The VPS observer records model calls and available token counts for the
cohort. The provider does not return verified monetary charges in the
observed model-call metadata.

## Incident post-mortem

- [Offline checker startup failure in CI](docs/postmortem/2026-12-21-offline-checker-import.md)

## Follow-up from PA3 and PA4 feedback

- The [PA3 CI link](PA3.md#3-repository-tag-and-ci-run) identifies the passing
  tag run. The [required checks snapshot](docs/pa5-main-required-checks.json)
  records the active `main` rules after adding `eval-gate`.
- Added separate tests for [valid text at the wrong evidence line](apps/backend/tests/semantic-checker.test.mjs)
  and the [exact pass sample with fixed seeds](apps/backend/integration/reviews.integration.mjs).
  The [held-out command](README.md#standalone-checker--evaluation) runs
  the live checker on the Docker host, where it can launch the judge sandbox.
- The CKEY model `thanhnhan9023/gemini-3.8-flash-high` is priced at
  520 VND per million input tokens and 1,300 VND per million output tokens,
  with a 26 VND minimum per request, per the
  [CKEY model listing](https://ckey.vn/llm-api/m/thanhnhan9023/gemini-3.8-flash-high)
  and the rate supplied by the operator. The two stored walkthrough calls
  used 855 input and 203 output tokens in total. Their combined token charge
  before the minimum is 0.7085 VND, so each falls below 26 VND.
  Applying the minimum per call gives **52 VND estimated**. An 80-submission
  lab with one model request per submission costs at least **2,080 VND**
  at this rate. Provider billing has not been reconciled.
- The follow-up worker code writes `estimatedCostVnd` in each priced
  `model.call` event when the provider reports both token counts. Unpriced
  models and missing usage have unknown cost. The deployed PA5 tag
  predates this instrumentation.

## Walkthrough recording

[PA5 walkthrough on the public deployment](https://labgrader.pro.vn/pa5-walkthrough.webm).
The recording uses a separate synthetic class, leaving the marking accounts
and lab available for the marking session.
