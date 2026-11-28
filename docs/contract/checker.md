# Standalone constraint checker — version 1

The CLI is an additional entry point to the worker's hard-rule and semantic
services. It does not judge C++ testcases, calculate grades or publish deductions.
Dataset solutions are already Accepted according to the dataset's author.

## Input and output

`npm run checker -- --data <folder> --predictions <file.jsonl>` reads only
`problems/<slug>/statement.md`, `constraints.json` and
`solutions/<slug>/s<digits>.cpp`. It never reads labels, tests or problem-specific
configuration. Each constraint has a unique nonempty id, text and a finite
deduction from 0 to 10; deductions are validated but not sent to the model.
Problem and solution discovery is sorted and independent of labels. Symlinks,
invalid UTF-8, malformed or empty datasets, duplicate constraints and source over
64 KiB are rejected. Limits: 100 constraints/problem, 1000 solutions/run,
10000 pairs, 64 MiB aggregate input and 128 KiB per statement.

Exactly one JSONL prediction is written per discovered solution/constraint:
solution (problem/stem), constraint, verdict (pass/violation/unsure) and evidence
({line,text}[]). Evidence uses original physical source lines. Output files must
be new and outside the dataset; existing files are never overwritten. Cancellation
and operational errors must not leave a complete-looking predictions file.
Exit 0 means generation completed, not that accuracy thresholds passed. Exit 2
means invalid input/configuration or infrastructure failure. Exit 3 means the
provider rejected a request permanently: output is still generated with later
semantic pairs unsure, and report.providerBlockedStatus records the HTTP status.
Messages are sanitized. Scoring is a separate invocation of unchanged eval.mjs.

## Runtime and model boundary

MODEL_OFF defaults to 1. It runs syntax-aware hard rules, emits unsure for every
semantic constraint, and never constructs a live provider or prepares model input.
CLI does not automatically load .env or database configuration. Live mode requires
explicit MODEL_OFF=0 and provider settings in the invoking environment:
MODEL_PROVIDER=gemini (default) with GEMINI_API_KEY/GEMINI_MODEL, or
MODEL_PROVIDER=ckey with CKEY_API_KEY/CKEY_MODEL. The latter uses the full
owner/model ID and CKEY's fixed HTTPS chat endpoint. Model calls
reuse schema, exact-evidence, privacy and timeout guards from the worker. The
per-problem call allowance applies to this invocation only; production lab limits
remain in PostgreSQL. CLI reruns are new runs, not a persistent billing cap.
CHECKER_REQUEST_INTERVAL_MS (0 by default, maximum 60000) spaces model request
starts globally, before the per-call timeout. Waiting is abortable. The live CLI
closes its call allowance after provider HTTP 400/401/403/404/410/422/429:
that call is provider-error,
later semantic pairs become unsure/call-limit without fabricated call records.
CHECKER_PROGRESS=1 prints counts, response-ID availability and fixed outcome
counts, not source, IDs, credentials or provider bodies. Metadata from a parsed
but rejected response (such as MAX_TOKENS) is retained through an explicitly typed
provider error; the decision still fails closed. Unknown usage stays null.

The report also records the selected provider/model and providerDiagnostics:
one numeric request index, HTTP status (or null) and allowlisted transport code
(or null) per fetch that resolves or fails before cancellation. For example,
UND_ERR_CONNECT_TIMEOUT identifies a connection failure; an HTTP 503 identifies
an upstream HTTP rejection. HTTP 200 with provider-error means failure after
headers (body read, parsing or response envelope); it is not a valid decision.
Unknown transport codes become OTHER_TRANSPORT_ERROR. No arbitrary error
messages, addresses, URLs, headers or response bodies enter these diagnostics.
Cancellation uses the existing timeout/shutdown path. Diagnostics do not retry
requests, change verdicts or infer missing provider IDs/usage. Model-off has an
empty diagnostics list. Existing run artifacts are never rewritten.

The host CLI isolates analysis in the existing Docker judge image; it requires
no database or worker. The standalone checker image instead runs the same trusted
Clang extractor inside the outer restricted container, without Docker access.
That image is model-off only, so no provider credential enters its analysis
environment. Submitted C++ is parsed, never executed. Bound CPU, memory, pids and
wall time when running this image, mount input read-only and provide only a
scratch /work plus a separate output directory. Live CLI runs use the isolated
host Docker adapter, not this offline extractor.

The calls JSONL sidecar contains sanitized model inputs, provider metadata,
elapsed time and fixed outcomes; model-off writes an empty call log. An additional
report JSON sidecar records decision reasons and counts without source or secrets.
Missing model metadata/cost is never fabricated. No live run or measured cost is
claimed by model-off evidence.

## Official fixture integrity

eval/official is an unmodified Git export from the user's supplied clone,
upstream revision 552c811. Exporting Git blobs avoids Windows checkout CRLF
conversion. Git attributes, ESLint and Prettier preserve those fixture bytes.
SHA-256 of eval.mjs begins c836edd8713521bb; labels.jsonl begins 262cda7b0ef5612e,
matching the PA3 rubric. Own labelled cases belong separately in eval/own.
