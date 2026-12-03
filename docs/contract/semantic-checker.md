# Semantic constraints and model providers — version 1

The production pipeline is judge AC, hard rules, then semantic checks. Only IDs
in the hard-rule report's semantic list may call the model. All hard-rule
decisions, including unsure, bypass the model. A semantic decision is a private
proposal, never a deduction, mark or publication action (FAQ-08/09).

`MODEL_OFF=1` is the default: every semantic constraint becomes unsure with reason
model-off and no provider connection. Live mode requires explicit configuration
and a provider API key stored only in ignored environment configuration. Unit tests
use fake providers and never call a live model.

Before any live call, the trusted Clang helper removes C++ comment tokens in a
fresh bounded sandbox, retaining physical lines and string/raw-string contents.
Only statement, one constraint's ID/text and numbered sanitized code lines enter
the request. No tests, deductions, submission/user IDs or authentication data are
sent. Known student email/local-part identifiers are checked after comment removal;
if they remain in code or instructional text, fail closed as privacy-blocked.
The checker does not claim to discover every arbitrary identity embedded in code.

Model output has exactly constraintId, verdict (pass/violation/unsure), evidence
({line,text}[]) and reason (bounded string). Unknown fields, wrong types, extra
IDs, malformed JSON or invalid enums yield unsure/invalid-schema. Violation
requires evidence. Every supplied line must match the original submitted line
exactly and contain non-comment code. A line changed by comment removal cannot
be quoted exactly by the model; it yields unsure/evidence-mismatch rather than
inventing or rewriting evidence. No evidence is accepted from a comment-only line.

A per-call deadline covers provider headers and body. Timeout aborts fetch and
becomes unsure/timeout even if a fake adapter ignores cancellation. Cancellation
from worker shutdown/lease loss propagates without completing a proposal. API,
refusal and output-limit failures become unsure/provider-error. There is no
automatic retry inside a semantic call. Late adapter results cannot be persisted.

The dataset CLI verifies a validated semantic violation with one fresh request.
The verifier sees the same sanitized input and reviews it independently using a
system instruction to check for compliant behavior. A violation requires a second
`violation` verdict with its own valid evidence. A `pass` from the verifier yields
`unsure` with `verification-disagreement`; verifier failures yield `unsure` with
their usual reason. Each verification uses the existing deadline, pacing and
per-problem call allowance, and its call log includes `stage: "verification"`.

Requests and responses are size limited to 256 KiB. Structured JSON output is
requested; local schema and exact-evidence validation still apply. MODEL_PROVIDER
defaults to gemini (GEMINI_API_KEY/GEMINI_MODEL, Google's fixed HTTPS
generateContent endpoint). Explicit MODEL_PROVIDER=ckey selects
CKEY_API_KEY/CKEY_MODEL and the fixed https://api.xah.io/v1/chat/completions
endpoint with Bearer authentication. CKEY_MODEL is the full owner/model ID;
credentials are never silently reused between providers. There is no automatic
model or provider fallback. CKEY requests one non-streamed choice, a strict JSON
schema, no tools and at most 2048 output tokens. The system prompt repeats the
schema and requires raw JSON because intermediary routes may not enforce
response_format. Markdown-fenced output is still rejected, never repaired.
Refusals, tool calls, extra choices and non-stop finish reasons fail closed.
Parsed response ID/model/usage
remain available on rejected output; missing values stay missing. Completion
token usage already includes reasoning tokens and is not counted twice.
Keys never enter a query string, browser or C++ sandbox. Redirects are rejected.
Raw provider failures are not logged. Both worker and host CLI use the same
provider selection and semantic guards; model-off constructs neither adapter.

The worker stores semantic reports atomically with the fenced judge completion,
checking the current statement/constraint snapshot and exact evidence again.
Call logs contain sanitized request data, actual provider response ID/model/token
counts when available, elapsed time and a fixed outcome. Missing metadata stays
missing; a fake run is never presented as real-provider evidence. Model-off and
pre-call failures have no call log. A persistent per-lab call allowance limits
attempts across worker restarts; it is not a monetary budget or a substitute for
provider billing limits. Monetary accounting and a real dev-set evaluation remain
separate work before claiming the full cost/eval requirements.

The subsequent [TA review feature](ta-review.md) now reads these stored proposals,
allows audited human decisions and preserves student response privacy. Publish
remains separate; neither this checker nor TA review writes a published mark.
