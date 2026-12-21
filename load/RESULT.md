# PA5 load-test result

## Comparison across runs

| Measure                                   |  1 worker, 20 Dec | 3 workers, 21 Dec | 4 workers, 21 Dec | 4 workers with cleanup optimization, 21 Dec |
| ----------------------------------------- | ----------------: | ----------------: | ----------------: | ------------------------------------------: |
| Accepted / completed AC                   |           80 / 80 |           80 / 80 |           80 / 80 |                                     80 / 80 |
| Failed / duplicated / retried jobs        |         0 / 0 / 0 |         0 / 0 / 0 |         0 / 0 / 0 |                                   0 / 0 / 0 |
| HTTP 5xx responses                        |                 0 |                 0 |                 0 |                                           0 |
| API receive window                        |           4.878 s |           4.842 s |           5.394 s |                                     4.347 s |
| Peak concurrently running jobs            |                 1 |                 3 |                 4 |                                           4 |
| Peak queued jobs in lab samples           |                76 |                72 |                72 |                                          72 |
| Peak queued jobs in Prometheus            |                77 |                68 |                71 |                                          64 |
| Peak oldest queued job age in lab samples |         168.359 s |          84.328 s |          77.269 s |                                    72.158 s |
| Submission to stored verdict p50          |          88.634 s |          46.271 s |          43.358 s |                                    42.160 s |
| Submission to stored verdict p95          |         164.850 s |          85.091 s |          77.659 s |                                    74.193 s |
| Worker attempt p50 / p95 from Jaeger      | 2.197 s / 2.344 s | 3.428 s / 4.026 s | 4.233 s / 4.740 s |                           3.901 s / 4.803 s |
| First accepted submission to last verdict |         178.099 s |          94.511 s |          86.314 s |                                    81.278 s |
| Peak sampled host CPU usage while judging |             35.7% |             80.1% |             90.8% |                                       89.0% |
| Verdicts within 60 seconds                |    27/80 (33.75%) |    53/80 (66.25%) |    56/80 (70.00%) |                              60/80 (75.00%) |
| 95% SLO                                   |            Missed |            Missed |            Missed |                                      Missed |

The VPS kept four workers. Relative to three, three more submissions met
60 seconds, p95 dropped by 7.432 seconds, and the workload still returned
zero HTTP 5xx responses. Peak CPU rose by 10.7 percentage points. The run
still fell 20 on-time verdicts short of the 76 required for the SLO.

The optimized four-worker run completed four more verdicts within 60 seconds.
Submission-to-verdict p95 fell by 3.466 seconds, and the queue drained
5.036 seconds sooner. The latest run still fell 16 on-time verdicts short.

## One-worker baseline

The public API accepted **80 of 80 submissions**, and the production worker
stored **80 AC verdicts**. PostgreSQL recorded the burst in **4.878 seconds**.
The queue finished in **178.099 seconds** from the first accepted submission.
**27 of 80 (33.75%)** received a verdict within 60 seconds against the 95% SLO.
The production SLO alert fired.

## Run

| Field         | Recorded value                                                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Burst started | 2026-12-20 14:32:35.355 UTC (21:32:35.355 UTC+07)                                                                                             |
| Public API    | [labgrader.pro.vn/api/](https://labgrader.pro.vn/api/)                                                                                        |
| Deployment    | `22b3674f5a243b8d7fa94b3e9828782d43993d7d`                                                                                                    |
| Fixture       | `lab-pa5-load-c058d76f46b8fce3`, 80 distinct synthetic student accounts, one C++17 submission per student                                     |
| Workload      | Compile and run a program that prints `42` against one test case. The production Docker sandbox was active. The lab had no model constraints. |

The Node.js client ran on the VPS and sent requests through public HTTPS.
The [containerized rerun command](../PA5.md#load-test) uses the same client.
Login was completed before the burst, in groups of 20 that respected the
API's authentication rate limit.

## Results

| Measure                                                       |                                                             Value |
| ------------------------------------------------------------- | ----------------------------------------------------------------: |
| HTTP 202 receipts                                             |                                                                80 |
| Stored verdicts                                               |                                                             80 AC |
| Failed, pending, rejected, or unconfirmed submissions         |                                                                 0 |
| Duplicate submissions                                         |                0 (80 histories checked; PostgreSQL count matched) |
| HTTP 5xx responses / login 429 responses / retried judge jobs |                                                         0 / 0 / 0 |
| Client dispatch window / API receive window                   |                                                   29 ms / 4.878 s |
| Submission to stored verdict p50 / p95                        |                                              88.634 s / 164.850 s |
| Longest submission-to-verdict time                            |                                                         173.221 s |
| Sandbox execution p50 / p95                                   |                                                 2.184 s / 2.327 s |
| Worker attempt p50 / p95                                      |                                                 2.197 s / 2.344 s |
| First accepted submission to last verdict                     |                                                         178.099 s |
| Peak queue depth                                              |                    77 in Prometheus; 76 in the sampled lab cohort |
| Oldest queued job age                                         | 168.359 s peak in the sampled lab cohort; 165.764 s in Prometheus |
| Submissions reaching the model / model calls / provider cost  |                                                        0 / 0 / $0 |

Submission-to-verdict latency is `judge_results.completed_at` minus
`submissions.submitted_at` for each result. The client only sees a terminal
status on its next poll, so its p50 and p95 also include HTTP and polling
time. Sandbox and worker durations come from 80 Jaeger traces. The model
count was zero in both the traces and the lab's stored usage counter.

### Client output

```json
{
  "event": "load.summary",
  "utc": "2026-12-20T14:35:37.422Z",
  "target": 80,
  "sent": 80,
  "sentWindowMs": 29,
  "accepted": 80,
  "completed": 80,
  "verdicts": { "AC": 80 },
  "failed": 0,
  "pending": 0,
  "rejectedOrUnconfirmed": 0,
  "createdTwice": 0,
  "historyChecks": 80,
  "login429": 0,
  "http5xx": 0,
  "requestStatuses": { "200": 1128, "202": 80 },
  "clientObservedP50Ms": 97034,
  "clientObservedP95Ms": 174509,
  "clientObservedDrainMs": 180771
}
```

## Queue and SLO timeline

Times on 20 December 2026 are in UTC.

| Time         | Observation                                                            |
| ------------ | ---------------------------------------------------------------------- |
| 14:32:35.455 | First submission accepted by the API                                   |
| 14:32:40.333 | Last submission accepted by the API                                    |
| 14:32:43.208 | Cohort sample showed 76 waiting and one running                        |
| 14:33:51.246 | Prometheus marked `SubmissionResultLatencySLOBreach` pending at 33.75% |
| 14:35:33.554 | PostgreSQL recorded the last verdict                                   |
| 14:35:52.662 | The VPS sampler first observed the alert firing at 33.75%              |
| 14:36:10.704 | Observation ended with the queue empty and the alert firing            |

![Grafana dashboard during the 80-student load test, showing queued jobs, oldest job age, verdict latency, SLO compliance, and the firing alert](grafana-load-80.png)

The one-worker Grafana capture shows the historical window from 14:32:25
to 14:36:10 UTC on 20 December 2026. The six panels capture the queue
draining, 27 of 80 verdicts within 60 seconds, and the SLO alert firing.

[Grafana dashboard for this run](http://127.0.0.1:3001/d/leetkob-queue-slo?from=1797777145355&to=1797777370704)
opens through the [SSH tunnel](../docs/observability.md#enable-on-the-deployment-host).
Prometheus was up for the full captured range. Its stored `ALERTS` series
confirmed the firing state.
The private VPS directory `~/.local/state/leetkob-load/lab-pa5-load-c058d76f46b8fce3/`
holds the client output, cohort samples, alert history, and trace summary.

## First bottleneck

Only one job ran at a time while other jobs waited. The
[worker loop](../apps/backend/src/worker/worker.service.ts#L212)
awaits each job before claiming the next, and the trace p50 for a worker
attempt was 2.197 seconds. The four-vCPU host stayed below 36% aggregate
sampled CPU usage and had at least 2.64 GiB of available memory while
the queue was active. The measured throughput was limited by the
single worker for this workload. The burst and SLO evidence support
testing bounded worker concurrency in a separate run. The deployed
worker configuration was kept for this measurement.

All 80 synthetic student accounts were locked and their sessions revoked
after the run. The lab, submissions and verdicts remain as test evidence.

## Three-worker rerun

On 21 December 2026 at **01:55:59.216 UTC (08:55:59.216 UTC+07)**, the
VPS submitted 80 solutions through the same
[public API](https://labgrader.pro.vn/api/) at release
`22b3674f5a243b8d7fa94b3e9828782d43993d7d`. The new synthetic lab
`lab-pa5-load-29642a40ee6f2bc3` used the same client, C++17 program, one
test case and Docker sandbox as the baseline. Both fixtures had zero
model calls. The [systemd configuration](../deploy/systemd/leetkob-worker-replica@.service)
added two replicas to the primary. Database sampling confirmed three
jobs running concurrently, and all three workers stayed active through
the observation.

Three workers reduced p95 by about 48% and finished the burst about
84 seconds sooner. The rerun still fell **23 on-time verdicts short** of
the 76 required. Individual worker attempts took longer under concurrent
load, while burst throughput reached about 1.88 times the baseline.
Prometheus and the lab sampler sample at different intervals, which
explains the different observed queue peaks.

### Alert and evidence

| Time on 21 December 2026 (UTC) | Observation                                                 |
| ------------------------------ | ----------------------------------------------------------- |
| 01:55:59.309                   | API accepted the first submission                           |
| 01:56:04.151                   | API accepted the last submission                            |
| 01:57:21.246                   | Prometheus marked the SLO breach pending at 66.25%          |
| 01:57:33.820                   | PostgreSQL stored the last verdict                          |
| 01:59:22.684                   | The VPS sampler first observed the alert firing             |
| 01:59:34.723                   | Observation ended with the queue empty and the alert firing |

The [three-worker Grafana time range](http://127.0.0.1:3001/d/leetkob-queue-slo?from=1797818149216&to=1797818374723)
opens through the same SSH tunnel. Prometheus remained up and its
`ALERTS` series recorded the firing state. The private VPS directory
`~/.local/state/leetkob-load/lab-pa5-load-29642a40ee6f2bc3/` holds the
client logs, PostgreSQL samples, historical Prometheus series, trace
summary and worker status before and after the run. All 80 synthetic
accounts were locked and their sessions revoked afterward.

```json
{
  "event": "load.summary",
  "utc": "2026-12-21T01:57:39.109Z",
  "target": 80,
  "sent": 80,
  "sentWindowMs": 23,
  "accepted": 80,
  "completed": 80,
  "verdicts": { "AC": 80 },
  "failed": 0,
  "pending": 0,
  "rejectedOrUnconfirmed": 0,
  "createdTwice": 0,
  "historyChecks": 80,
  "login429": 0,
  "http5xx": 0,
  "requestStatuses": { "200": 710, "202": 80 },
  "clientObservedP50Ms": 54180,
  "clientObservedP95Ms": 91840,
  "clientObservedDrainMs": 98212
}
```

## Four-worker rerun

The client sent 80 submissions at **02:12:46.174 UTC (09:12:46.174 UTC+07)**
on 21 December 2026 through the same
[public API](https://labgrader.pro.vn/api/) at release
`22b3674f5a243b8d7fa94b3e9828782d43993d7d`. The fresh synthetic lab
`lab-pa5-load-da6219ca720192e3` reused the same client, C++17 program,
single test case and Docker sandbox. The 80 Jaeger traces had zero model
calls, consistent with the lab's stored usage counter.

Worker `@4` ran as a time-limited trial. The trial was configured to stop
the fourth worker if submission integrity regressed, HTTP 5xx appeared,
fewer submissions met 60 seconds, or p95 exceeded the three-worker run.
The previous cohort's SLO alert cleared before the new burst. The trial
met the retention criteria, so the VPS installed the
[fourth-worker drop-in](../deploy/systemd/91-pa5-fourth-replica.conf).
The primary and all three replicas were active with zero restarts after
the trial. The CPU measurements were sampled while jobs were queued or
running. The observed mean was 81.8%, and the peak was 90.8%.

### Alert and evidence

| Time on 21 December 2026 (UTC) | Observation                                                 |
| ------------------------------ | ----------------------------------------------------------- |
| 02:12:46.294                   | API accepted the first submission                           |
| 02:12:51.688                   | API accepted the last submission                            |
| 02:14:06.246                   | Prometheus marked the SLO breach pending at 70%             |
| 02:14:12.608                   | PostgreSQL stored the last verdict                          |
| 02:16:09.229                   | The VPS sampler first observed the alert firing             |
| 02:16:24.273                   | Observation ended with the queue empty and the alert firing |

Prometheus stayed up in the
[four-worker Grafana time range](http://127.0.0.1:3001/d/leetkob-queue-slo?from=1797819156174&to=1797819384273)
and recorded the firing state in `ALERTS`. The private VPS directory
`~/.local/state/leetkob-load/lab-pa5-load-da6219ca720192e3/` contains the
client logs, PostgreSQL samples, Prometheus history, trace summary, and
worker status before and after the trial. The synthetic students were
locked and their sessions revoked after completion.

```json
{
  "event": "load.summary",
  "utc": "2026-12-21T02:14:17.818Z",
  "target": 80,
  "sent": 80,
  "sentWindowMs": 34,
  "accepted": 80,
  "completed": 80,
  "verdicts": { "AC": 80 },
  "failed": 0,
  "pending": 0,
  "rejectedOrUnconfirmed": 0,
  "createdTwice": 0,
  "historyChecks": 80,
  "login429": 0,
  "http5xx": 0,
  "requestStatuses": { "200": 684, "202": 80 },
  "clientObservedP50Ms": 50653,
  "clientObservedP95Ms": 84445,
  "clientObservedDrainMs": 90527
}
```

## Four-worker rerun after cleanup optimization

The burst started at **02:53:54.601 UTC (09:53:54.601 UTC+07)** on 21
December 2026 through the same [public API](https://labgrader.pro.vn/api/).
[PR #18](https://github.com/QuocHuy615/Lab-Grader/pull/18) passed CI and the
public version endpoint confirmed release
`80fa47f3c99aeee2d45e314ae4c905274f94645c`. The new synthetic lab
`lab-pa5-load-9c6b74b9b455c614` used the same C++17 program, single test case,
Docker image policy, four workers and sandbox limits as the previous run.
Each synthetic student submitted once. All 80 jobs reached AC, with no
duplicates, retries, HTTP 5xx responses or model calls.

### Sandbox timings on the VPS

Jaeger contained 80 complete sets of phase spans. The table aggregates
wall time per job before calculating percentiles. Create, start and
cleanup each include both the compiler container and the test container.

| Phase                     |     p50 |     p95 |
| ------------------------- | ------: | ------: |
| Create                    | 0.555 s | 0.700 s |
| Start                     | 0.740 s | 0.905 s |
| Compile                   | 1.020 s | 1.591 s |
| Read executable           | 0.184 s | 0.260 s |
| Write executable          | 0.189 s | 0.293 s |
| Run test                  | 0.188 s | 0.265 s |
| Cleanup                   | 0.938 s | 1.150 s |
| Create and start combined | 1.318 s | 1.563 s |
| Whole sandbox             | 3.870 s | 4.776 s |

The normal cleanup path saves one Docker lookup per container. A local
check observed 14 Docker CLI calls per one-test job after the change,
down from 16. It still checks ownership and confirms removal. The
four-worker VPS sandbox p50 moved from 4.205 s to 3.870 s. Per-phase
production spans start with this release, so the earlier VPS run provides
a comparison for the whole sandbox duration.

### Alert and evidence

| Time on 21 December 2026 (UTC) | Observation                                                 |
| ------------------------------ | ----------------------------------------------------------- |
| 02:53:54.728                   | API accepted the first submission                           |
| 02:53:59.075                   | API accepted the last submission                            |
| 02:55:16.006                   | PostgreSQL stored the last verdict                          |
| 02:55:21.246                   | Prometheus marked the SLO breach pending at 75%             |
| 02:57:23.460                   | The VPS sampler first observed the alert firing             |
| 02:57:32.491                   | Observation ended with the queue empty and the alert firing |

Prometheus stayed up across the
[optimized-run Grafana time range](http://127.0.0.1:3001/d/leetkob-queue-slo?from=1797821624601&to=1797821852491)
and recorded the firing state. The private VPS directory
`~/.local/state/leetkob-load/lab-pa5-load-9c6b74b9b455c614/` holds the
client output, cohort samples, Prometheus history, trace phase summary and
worker states. All 80 synthetic accounts were locked and their sessions
revoked after the run.

```json
{
  "event": "load.summary",
  "utc": "2026-12-21T02:55:19.709Z",
  "target": 80,
  "sent": 80,
  "sentWindowMs": 33,
  "accepted": 80,
  "completed": 80,
  "verdicts": { "AC": 80 },
  "failed": 0,
  "pending": 0,
  "rejectedOrUnconfirmed": 0,
  "createdTwice": 0,
  "historyChecks": 80,
  "login429": 0,
  "http5xx": 0,
  "requestStatuses": { "200": 663, "202": 80 },
  "clientObservedP50Ms": 46868,
  "clientObservedP95Ms": 83729,
  "clientObservedDrainMs": 84192
}
```
