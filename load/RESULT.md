# PA5 load-test result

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

The production Grafana capture shows the historical window from 14:32:25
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
