# Submission logs and traces

`POST /labs/:labId/submissions` starts a server-side trace. When the API creates
the submission and job in one transaction, it saves the producer span's W3C
`traceparent` in `leetkob.judge_jobs`. The worker reads this value when it
claims the job and starts a consumer span in the same trace. A retry creates
another consumer span under the same producer. Older jobs with no saved context
start a worker trace when claimed.

The trace covers the HTTP request, queue insert, worker attempt, sandbox,
constraint checks, individual model calls when used, and result persistence.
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
