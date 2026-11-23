# Worker boundary

Reserved for the separately started worker process that consumes persistent jobs
and stores one effective set of verdicts. It may call judge/checker modules but
must not start the HTTP listener. The persistent `leetkob.judge_jobs` queue now
exists and student intake commits a unique job with each submission. No worker
entry point, claim/retry/lease logic or judge-result persistence exists yet.
Those require worker-restart and exactly-one-effective-result tests in the next
milestone; the current intake tests prove only persistence while no worker runs.
