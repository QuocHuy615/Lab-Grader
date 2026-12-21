# Submission logs and traces

`POST /labs/:labId/submissions` starts a server-side trace. When the API creates
the submission and job in one transaction, it saves the producer span's W3C
`traceparent` in `leetkob.judge_jobs`. The worker reads this value when it
claims the job and starts a consumer span in the same trace. A retry creates
another consumer span under the same producer. Older jobs with no saved context
start a worker trace when claimed.

The trace covers the HTTP request, queue insert, worker attempt, sandbox,
constraint checks, individual model calls when used, and result persistence.
The `judge.sandbox` span contains timings for `sandbox.launch`, `sandbox.compile`,
`sandbox.artifact.read`, `sandbox.artifact.write`, `sandbox.run`, and
`sandbox.cleanup`. The cleanup span has child timings for reading the owner
label (`sandbox.cleanup.inspect`), removing the container by full Docker ID
(`sandbox.cleanup.remove`), and confirming absence (`sandbox.cleanup.verify`).
These record elapsed time for Docker commands, including the wait for the
daemon's response. Older releases emitted `sandbox.create` and `sandbox.start`
as separate spans. The current worker launches a fresh container for compilation
and another for each executed test. A launch uses the validated sandbox policy,
starts the placeholder process, and completes before the supervisor runs
submission code. These spans measure wall time and use the same submission ID as
the enclosing worker span.
The worker span reports `queueAgeMs` from the original queue timestamp, including
any age accumulated before a retry. Model spans record the outcome and the model
and token counts when supplied by the provider.

## Find a submission

Copy the `submissionId` from the POST response. Search both API and worker
stdout logs for that ID and use their shared `traceId` to open the trace in
your trace viewer. A submission's JSON records include a timestamp, service,
level, event, span and parent span IDs, and a duration. Worker records also
include the job ID and attempt number. Logs and span attributes exclude source
code, test input and output, prompt text, auth tokens and student identifiers.

## Configure export

Apply migration `014_submission_trace_context.sql` before restarting the API
and worker. Keep the existing process logs enabled. To export traces, configure
an OTLP/HTTP collector in both process environments. When it listens on the
same host, the backend's ignored `.env` can include:

```dotenv
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://127.0.0.1:4318/v1/traces
```

Without an OTLP endpoint configured, the JSON logs still include trace and
span IDs. Validate the connection with a synthetic submission and confirm the
collector shows `leetkob-api` and `leetkob-worker` spans in one trace.

## Verify a production rollout

For the existing VPS, run the manual CI deployment from `main` with
`verify_submission_trace` selected. This starts the pinned Jaeger collector
with loopback-only ingestion and query ports, configures the existing release
checkout, and invokes the normal deployment script so migration 014 runs
before the API and worker restart.

The check signs in as a generated synthetic student in an isolated class and
submits one C++ program to the public API. It waits for AC and confirms the
parent relationships between the API and worker spans in Jaeger. The workflow
prints the deployed commit, submission ID and trace ID. It revokes the login
session and locks the synthetic account afterward. The lab, job and result
remain as synthetic test evidence.

Jaeger keeps traces in memory for this rollout. Its UI listens on
`127.0.0.1:16686` on the VPS. An operator with SSH access can view it through a
local port-forward, or use the trace ID from CI to query it on the VPS.

## Queue dashboard and SLO

Open **Lab Grader queue and SLO** in Grafana. Compare the number of queued
jobs, the age of the oldest waiting job, and the p50 and p95 time from
submission to persisted verdict. A delayed retry counts as waiting from
the time the job was originally queued. An empty queue reports an age of
zero. The latency panel includes verdicts recorded in the last 15 minutes
and stays empty when there are none. Use the worker's Jaeger spans to
isolate sandbox time from queue time when investigating a slow result.

The API response-rate panel shows all completed responses plus 4xx and 5xx
rates. Model panels use reports attached to completed verdicts over the last
15 minutes. They show call count, provider errors, timeouts, p95 latency,
semantic `unsure` share and provider-reported tokens. The call allowance
panel compares the highest number of reservations in any lab with the
configured per-lab cap. Token usage and call reservations track different
amounts. Verified monetary charges require a billing record from the provider.

The SLO is **at least 95% of accepted submissions receive a verdict within
60 seconds**. Prometheus uses a rolling 15-minute cohort ending 60 seconds
ago so every submission has the full minute to finish. A late verdict, a
failed job without a verdict, or a job still waiting beyond 60 seconds
counts as a miss. Any verdict counts as a completed grade, including WA
and CE. An empty cohort yields no SLO sample.

`SubmissionResultLatencySLOBreach` fires after the ratio has stayed below
95% for two minutes. In a cohort of 80 submissions, 76 on time meets the
objective and 75 triggers the alert if the breach persists.
`QueueMetricsUnavailable` fires after two minutes without a successful
scrape. Prometheus evaluates both rules every 15 seconds. The Grafana
**Alerts firing** panel reads the stored firing history. The deployment
keeps 30 days of Prometheus data and uses the dashboard and Prometheus UI
for alert review. [Prometheus alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)

### Enable on the deployment host

1. Set `METRICS_PORT=9464` in the release checkout's ignored `.env`.
   Use the normal [deployment procedure](../PA5.md#deploy) to apply
   migration `015_queue_metrics.sql` and restart the backend. Confirm
   `curl -fsS http://127.0.0.1:9464/metrics` returns samples on the host.
2. In that checkout, create `.secrets/observability.env`, readable only by
   the operator, with `GRAFANA_ADMIN_PASSWORD` set to a strong password.
   Give the container users read access to the tracked monitoring
   configuration after the deployment checkout, which uses a private
   umask. Run the following from the checkout with an account that owns
   the checkout and can manage Docker.

   ```sh
   chmod a+rx docker/observability
   find docker/observability/grafana -type d -exec chmod a+rx {} +
   git ls-files -z -- docker/observability | xargs -0 chmod a+r
   docker compose --env-file .secrets/observability.env \
     -f docker/observability/compose.yaml up -d
   ```

3. Forward the private ports from your computer, replacing `vps-host`
   with the SSH host you normally use.

   ```sh
   ssh -N -L 3001:127.0.0.1:3001 -L 9090:127.0.0.1:9090 deploy@vps-host
   ```

   Sign in to [Grafana](http://127.0.0.1:3001/d/leetkob-queue-slo) and
   verify **leetkob-queue** is **UP** on the
   [Prometheus targets page](http://127.0.0.1:9090/targets).
   Record the time range used for the 80-student test so that the queue and
   alert graphs can be compared against the submission logs afterward.

The Linux Compose stack uses host networking so the collector can scrape
the API process on the same machine. The metrics endpoint, Prometheus, and
Grafana all bind to loopback. For a local Docker Desktop run, enable host
networking in Docker Desktop first. [Docker host networking](https://docs.docker.com/engine/network/drivers/host/)

### Worker replicas on the VPS

Install the replica template and the primary worker drop-in from the
repository root as a VPS operator with sudo. The replica drop-in points at
the primary worker's existing host-specific override.

```sh
sudo install -m 0644 deploy/systemd/leetkob-worker-replica@.service \
  /etc/systemd/system/leetkob-worker-replica@.service
sudo install -d -m 0755 /etc/systemd/system/leetkob-worker-replica@.service.d
sudo ln -s /etc/systemd/system/leetkob-worker.service.d/override.conf \
  /etc/systemd/system/leetkob-worker-replica@.service.d/10-parent-settings.conf
sudo install -m 0644 deploy/systemd/90-pa5-replicas.conf \
  /etc/systemd/system/leetkob-worker.service.d/90-pa5-replicas.conf
sudo systemctl daemon-reload
sudo systemctl start leetkob-worker-replica@2.service leetkob-worker-replica@3.service
systemctl is-active leetkob-worker.service \
  leetkob-worker-replica@2.service leetkob-worker-replica@3.service
```

Install the separate fourth-worker drop-in to match the current VPS.

```sh
sudo install -m 0644 deploy/systemd/91-pa5-fourth-replica.conf \
  /etc/systemd/system/leetkob-worker.service.d/91-pa5-fourth-replica.conf
sudo systemctl daemon-reload
sudo systemctl start leetkob-worker-replica@4.service
systemctl is-active leetkob-worker-replica@4.service
```

The replicas follow the primary service through `Wants` and `PartOf`. The
usual deploy script stops the group before a migration and starts it again
afterward. [systemd unit dependencies](https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html)

To return to three workers, stop `leetkob-worker-replica@4.service`, remove
`91-pa5-fourth-replica.conf` from the primary service's drop-in directory,
and run `sudo systemctl daemon-reload`. To return to one worker, also stop
replicas `@2` and `@3`, remove `90-pa5-replicas.conf`, and reload systemd.
